const mongoose = require('mongoose');

const shareSchema = new mongoose.Schema(
  {
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      required: true,
      index: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    sharedWith: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    permission: {
      type: String,
      enum: ['view', 'download', 'edit', 'viewer', 'editor'],
      default: 'view',
    },
  },
  { timestamps: true }
);

shareSchema.index({ file: 1, sharedWith: 1 }, { unique: true });

module.exports = mongoose.model('Share', shareSchema);
