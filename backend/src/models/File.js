const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    type: {
      type: String,
      enum: ['file', 'folder'],
      required: true,
    },
    mimeType: {
      type: String,
      default: 'application/octet-stream',
    },
    extension: {
      type: String,
      default: '',
    },
    size: {
      type: Number,
      default: 0,
      min: 0,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    parentFolder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      default: null,
      index: true,
    },
    // Random UUID filename on storage backend (never uses user-supplied filename -> prevents path traversal)
    storageKey: {
      type: String,
      default: null,
    },
    storageProvider: {
      type: String,
      enum: ['local', 'gdrive'],
      default: 'local',
    },
    storageFileId: {
      type: String,
      default: null,
    },
    // AES-256-GCM Envelope Encryption metadata
    encryption: {
      algorithm: { type: String, default: 'aes-256-gcm' },
      iv: { type: String, default: null },          // hex 12-byte IV for file content
      authTag: { type: String, default: null },     // hex 16-byte GCM auth tag for file content
      encryptedDek: { type: String, default: null }, // hex DEK wrapped with Master KEK
      dekIv: { type: String, default: null },       // hex 12-byte IV for DEK wrapping
      dekAuthTag: { type: String, default: null },  // hex 16-byte GCM auth tag for DEK
    },
    sha256: {
      type: String,
      default: null,
    },
    visibility: {
      type: String,
      enum: ['private', 'shared', 'public'],
      default: 'private',
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected'],
      default: 'none',
    },
    cdnUrl: {
      type: String,
      default: null,
    },
    cdnProvider: {
      type: String,
      enum: ['local', 'cloudinary', 'r2'],
      default: 'local',
    },
    tags: {
      type: [String],
      default: [],
    },
    description: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    aiSummary: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    version: {
      type: Number,
      default: 1,
    },
    versions: [
      {
        versionNumber: Number,
        storageKey: String,
        encryption: {
          algorithm: String,
          iv: String,
          authTag: String,
          encryptedDek: String,
          dekIv: String,
          dekAuthTag: String,
        },
        size: Number,
        sha256: String,
        mimeType: String,
        uploadedAt: { type: Date, default: Date.now },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
    ],
    isTrashed: {
      type: Boolean,
      default: false,
      index: true,
    },
    trashedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

fileSchema.index({ owner: 1, parentFolder: 1, isTrashed: 1 });

module.exports = mongoose.model('File', fileSchema);
