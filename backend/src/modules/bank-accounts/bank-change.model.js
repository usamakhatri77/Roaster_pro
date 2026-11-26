import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const bankChangeRequestSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    requestedBy: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['add', 'update', 'remove'], required: true },
    proposed: {
      accountName: String,
      bsb: String,
      accountNumberEncrypted: { type: String, select: false },
      last4: String,
      splitType: String,
      splitValue: Number,
    },
    existingAccountIndex: Number,
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewedAt: Date,
    reviewNote: String,
  },
  { timestamps: true },
);

bankChangeRequestSchema.index({ company: 1, status: 1 });
bankChangeRequestSchema.index({ employee: 1 });

export const BankChangeRequest = mongoose.model('BankChangeRequest', bankChangeRequestSchema);
