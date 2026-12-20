const crypto = require("crypto");
const File = require("../model/File");
const ShareLink = require("../model/ShareLink");
const encryptionService = require("./encryption.service");
const storageService = require("./storage.service");
const { validateUploadedFile } = require("./fileValidation.service");

const FILE_PUBLIC_FIELDS = "-storagePath -storedName -__v";
const ACTIVE_FILTER = { uploadStatus: "ACTIVE" };

const createServiceError = (message, code, statusCode = 400) => {
  const error = new Error(message);
  error.code = code;
  error.statusCode = statusCode;
  return error;
};

const uploadFile = async (fileData, ownerId) => {
  if (!fileData || !Buffer.isBuffer(fileData.buffer)) {
    throw createServiceError(
      "A file buffer is required for upload.",
      "INVALID_FILE"
    );
  }

  if (!ownerId) {
    throw createServiceError("Owner ID is required.", "UNAUTHORIZED", 401);
  }

  await validateUploadedFile(fileData);

  const storedName = `${crypto.randomUUID()}.enc`;
  const encryptedBuffer = encryptionService.encryptFile(fileData.buffer);

  // 1. Intent log in MongoDB before touching object storage
  const fileRecord = await File.create({
    originalName: fileData.originalname,
    storedName,
    mimeType: fileData.mimetype,
    size: fileData.size,
    storagePath: storedName,
    encryptionStatus: "encrypted",
    uploadStatus: "PENDING",
    owner: ownerId,
  });

  // 2. Upload encrypted blob to S3 / storage
  let storagePath;
  try {
    storagePath = await storageService.storeFile(encryptedBuffer, storedName);
  } catch (storageError) {
    await File.updateOne(
      { _id: fileRecord._id },
      {
        uploadStatus: "FAILED",
        uploadError: storageError.message || "Storage upload failed.",
      }
    ).catch((dbErr) => console.error("Failed to mark upload FAILED:", dbErr));
    throw storageError;
  }

  // 3. Promote to ACTIVE; compensate by deleting S3 object if DB update fails
  try {
    const activeRecord = await File.findOneAndUpdate(
      { _id: fileRecord._id, uploadStatus: "PENDING" },
      { $set: { storagePath, uploadStatus: "ACTIVE", uploadError: null } },
      { new: true }
    ).select(FILE_PUBLIC_FIELDS);

    if (!activeRecord) {
      throw createServiceError(
        "Upload state conflict while finalizing record.",
        "UPLOAD_CONFLICT",
        409
      );
    }

    return activeRecord;
  } catch (finalizeError) {
    await storageService
      .deleteFile(storagePath)
      .catch((s3Err) => console.error("S3 rollback failed:", s3Err));

    await File.updateOne(
      { _id: fileRecord._id },
      {
        uploadStatus: "FAILED",
        uploadError: finalizeError.message || "Metadata finalization failed.",
      }
    ).catch((dbErr) => console.error("Failed to mark upload FAILED:", dbErr));

    throw finalizeError;
  }
};

const getFiles = async (ownerId) => {
  if (!ownerId) {
    throw createServiceError("Owner ID is required.", "UNAUTHORIZED", 401);
  }
  return File.find({ owner: ownerId, ...ACTIVE_FILTER })
    .select(FILE_PUBLIC_FIELDS)
    .sort({ createdAt: -1 });
};

const getFile = async (fileId, ownerId) => {
  if (!ownerId) {
    throw createServiceError(
      "Owner authentication is required.",
      "UNAUTHORIZED",
      401
    );
  }
  return File.findOne({ _id: fileId, owner: ownerId, ...ACTIVE_FILTER }).select(
    FILE_PUBLIC_FIELDS
  );
};

// ownerId is optional because public share links also call downloadFile
const downloadFile = async (fileId, ownerId) => {
  const query = { _id: fileId, ...ACTIVE_FILTER };
  if (ownerId) query.owner = ownerId;

  const file = await File.findOne(query);
  if (!file) {
    return null;
  }

  const encryptedBuffer = await storageService.readFile(file.storagePath);
  const buffer = encryptionService.decryptFile(encryptedBuffer);

  return { file, buffer };
};

const deleteFile = async (fileId, ownerId) => {
  if (!ownerId) {
    throw createServiceError(
      "Owner authentication is required.",
      "UNAUTHORIZED",
      401
    );
  }

  const file = await File.findOne({ _id: fileId, owner: ownerId });
  if (!file) {
    return null;
  }

  if (file.storagePath) {
    await storageService
      .deleteFile(file.storagePath)
      .catch((err) => console.error("Storage delete failed:", err));
  }
  await ShareLink.deleteMany({ file: file._id });
  await file.deleteOne();

  return file;
};

// Crash-recovery sweep for stale PENDING records (>15 min)
const cleanupStalePendingUploads = async (maxAgeMs = 15 * 60 * 1000) => {
  const cutoff = new Date(Date.now() - maxAgeMs);
  const stale = await File.find({
    uploadStatus: "PENDING",
    createdAt: { $lt: cutoff },
  });

  let cleaned = 0;
  for (const doc of stale) {
    if (doc.storagePath) {
      await storageService.deleteFile(doc.storagePath).catch(() => {});
    }
    await File.updateOne(
      { _id: doc._id, uploadStatus: "PENDING" },
      { $set: { uploadStatus: "FAILED", uploadError: "Stale pending upload swept." } }
    );
    cleaned += 1;
  }
  return cleaned;
};

module.exports = {
  uploadFile,
  getFiles,
  getFile,
  downloadFile,
  deleteFile,
  cleanupStalePendingUploads,
};
