const path = require("node:path");
const FileType = require("file-type");
const JSZip = require("jszip");

const MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_TXT_CHARS = 5 * 1024 * 1024;

const fail = (message, code = "INVALID_FILE_CONTENT", statusCode = 400) => {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
};

async function validatePdf(buffer) {
  if (buffer.length < 16 || !buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw fail("Invalid or corrupted PDF file signature.");
  }

  const tail = buffer.subarray(Math.max(0, buffer.length - 2048)).toString("latin1");
  if (!tail.includes("%%EOF")) {
    throw fail("Malformed PDF: missing EOF marker.");
  }

  const sample = buffer.toString("latin1");
  if (!sample.includes("/Root") && !sample.includes("trailer")) {
    throw fail("Malformed PDF: missing document catalog or trailer.");
  }
}

async function validateDocx(buffer) {
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
  } catch {
    throw fail("Corrupted or invalid DOCX archive.");
  }

  const requiredEntries = ["[Content_Types].xml", "word/document.xml"];
  for (const entry of requiredEntries) {
    if (!zip.file(entry)) {
      throw fail(`Invalid DOCX structure: missing ${entry}.`);
    }
  }

  let totalUncompressed = 0;
  const entries = Object.values(zip.files).filter((f) => !f.dir);
  if (entries.length > 2000) {
    throw fail("DOCX archive contains too many entries.");
  }

  for (const file of entries) {
    const data = await file.async("nodebuffer");
    totalUncompressed += data.length;
    if (totalUncompressed > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw fail("DOCX uncompressed content exceeds safety limit.");
    }
  }

  const docXml = await zip.file("word/document.xml").async("string");
  if (!docXml.includes("<w:document") && !docXml.includes(":document")) {
    throw fail("Invalid DOCX document XML.");
  }
}

function validateDoc(buffer) {
  const oleMagic = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  if (buffer.length < 512 || !buffer.subarray(0, 8).equals(oleMagic)) {
    throw fail("Invalid or corrupted legacy DOC file.");
  }
}

function validateTxt(buffer) {
  if (buffer.includes(0x00)) {
    throw fail("TXT file contains binary null bytes and was rejected.");
  }

  let decoded;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw fail("TXT file must be valid UTF-8 text.");
  }

  if (decoded.length > MAX_TXT_CHARS) {
    throw fail("TXT file exceeds maximum text length.");
  }
}

exports.validateUploadedFile = async (fileData) => {
  if (!fileData || !Buffer.isBuffer(fileData.buffer) || fileData.buffer.length === 0) {
    throw fail("Uploaded file is empty or invalid.", "INVALID_FILE");
  }

  const ext = path.extname(fileData.originalname || "").toLowerCase();
  const detected = await FileType.fromBuffer(fileData.buffer);

  if (ext === ".pdf") {
    if (detected && detected.mime !== "application/pdf") {
      throw fail("File content does not match PDF signature.");
    }
    await validatePdf(fileData.buffer);
    return;
  }

  if (ext === ".docx") {
    if (
      detected &&
      detected.mime !==
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      throw fail("File content does not match DOCX signature.");
    }
    await validateDocx(fileData.buffer);
    return;
  }

  if (ext === ".doc") {
    if (detected && detected.mime !== "application/msword") {
      throw fail("File content does not match DOC signature.");
    }
    validateDoc(fileData.buffer);
    return;
  }

  if (ext === ".txt") {
    if (detected) {
      throw fail("Disguised binary file rejected as TXT.");
    }
    validateTxt(fileData.buffer);
    return;
  }

  throw fail("Unsupported file extension.", "INVALID_FILE_TYPE");
};
