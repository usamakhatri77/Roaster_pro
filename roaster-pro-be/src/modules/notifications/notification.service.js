import { ACCESS } from '../../config/access.policy.js';
import { User } from '../users/user.model.js';
import { Notification } from './notification.model.js';

/**
 * In-app notifications. Delivery is a database row the portal and app shell poll; add push or
 * email here later without touching callers.
 */

/** Sends one notification to each user (duplicates and empties are ignored). */
export async function notify(userIds, { title, body = '', link = '' }) {
  const ids = [...new Set(userIds.filter(Boolean).map(String))];
  if (!ids.length) return 0;
  await Notification.insertMany(ids.map((user) => ({ user, title, body, link })));
  return ids.length;
}

/** Notifies the company's managers (see ACCESS.notifiedManagers). */
export async function notifyManagers(company, payload) {
  const managers = await User.find({ company, role: { $in: ACCESS.notifiedManagers }, isActive: true }, '_id').lean();
  return notify(
    managers.map((m) => m._id),
    payload,
  );
}

export async function listNotifications(userId, limit = 30) {
  const [items, unread] = await Promise.all([
    Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ user: userId, readAt: null }),
  ]);
  return { notifications: items, unread };
}

/** Marks the given notifications (or all of them) as read. */
export async function markRead(userId, ids) {
  const filter = { user: userId, readAt: null, ...(ids?.length && { _id: { $in: ids } }) };
  await Notification.updateMany(filter, { readAt: new Date() });
}
