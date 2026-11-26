import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const bankAuditSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    action: { type: String, enum: ['add', 'update', 'remove', 'approve', 'reject'], required: true },
    performedBy: { type: ObjectId, ref: 'User', required: true },
    details: { bsb: String, last4: String, accountName: String, splitType: String, splitValue: Number },
    changeRequestId: { type: ObjectId, ref: 'BankChangeRequest' },
  },
  { timestamps: true },
);

bankAuditSchema.index({ company: 1, employee: 1 });

export const BankAudit = mongoose.model('BankAudit', bankAuditSchema);
