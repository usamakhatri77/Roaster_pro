import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const taskSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    title: { type: String, required: true },
    owner: String,
    group: String,
    /** 'YYYY-MM-DD'. */
    due: String,
    /** Set for tasks that tick themselves from data (see HR_POLICY.onboarding.tasks). */
    auto: { type: String, default: null },
    done: { type: Boolean, default: false },
    doneAt: Date,
    doneBy: { type: ObjectId, ref: 'User' },
  },
  { _id: false },
);

/** A new hire's checklist (Module 13). Complete when every task is done. */
const onboardingSchema = new mongoose.Schema(
  {
    company: { type: ObjectId, ref: 'Company', required: true },
    employee: { type: ObjectId, ref: 'User', required: true },
    startDate: { type: String, required: true },
    tasks: [taskSchema],
    status: { type: String, enum: ['active', 'complete'], default: 'active' },
    completedAt: Date,
    createdBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

onboardingSchema.index({ company: 1, status: 1, startDate: 1 });
onboardingSchema.index({ employee: 1 }, { unique: true });

export const Onboarding = mongoose.model('Onboarding', onboardingSchema);
