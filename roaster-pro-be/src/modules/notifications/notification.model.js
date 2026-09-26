import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/** An in-app notification (roster published, request approved, geofence alert…). Kept 90 days. */
const notificationSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    /** Frontend path to open, e.g. "/portal/roster". */
    link: { type: String, default: '' },
    readAt: Date,
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
  },
  {
    toJSON: {
      transform: (_doc, ret) => ({ id: String(ret._id), title: ret.title, body: ret.body, link: ret.link, read: Boolean(ret.readAt), createdAt: ret.createdAt }),
    },
  },
);

notificationSchema.index({ user: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
