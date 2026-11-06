import { HR_POLICY } from '../../config/hr.policy.js';
import { AppError } from '../../lib/errors.js';
import { notify } from '../notifications/notification.service.js';
import { User } from '../users/user.model.js';
import { Appraisal } from './appraisal.model.js';

const A = HR_POLICY.appraisals;
const round2 = (n) => Math.round(n * 100) / 100;
const nameOf = (u) => (u?.firstName ? `${u.firstName} ${u.lastName}` : '');

/** Weighted overall score, 1–5. Null until every KPI has a score of the given kind. */
export function weightedScore(kpis, kind = 'score') {
  if (!kpis.length || kpis.some((k) => k[kind] == null)) return null;
  return round2(kpis.reduce((s, k) => s + k[kind] * k.weight, 0));
}

/** The band (label, tone, bonus multiplier) a score falls into. */
export const bandFor = (score) => (score == null ? null : A.bands.find((b) => score >= b.min));

const populate = (q) => q.populate('employee', 'firstName lastName employeeId position').populate('reviewer', 'firstName lastName');

function present(a) {
  const live = weightedScore(a.kpis);
  const band = a.status === 'signed' || a.status === 'acknowledged' ? A.bands.find((b) => b.label === a.band) : bandFor(live);
  return {
    id: String(a._id),
    employee: { id: String(a.employee._id ?? a.employee), name: nameOf(a.employee), employeeId: a.employee.employeeId, position: a.employee.position ?? '' },
    reviewer: { id: String(a.reviewer._id ?? a.reviewer), name: nameOf(a.reviewer) },
    cycle: a.cycle,
    status: a.status,
    kpis: a.kpis.map((k) => ({ key: k.key, label: k.label, weight: k.weight, self: k.self, score: k.score })),
    selfScore: weightedScore(a.kpis, 'self'),
    overall: a.overall ?? live,
    band: band ? { label: band.label, tone: band.tone, bonusMultiplier: band.bonusMultiplier } : null,
    bonusMultiplier: a.bonusMultiplier,
    bonusPaid: Boolean(a.bonusPaidRun),
    employeeComment: a.employeeComment,
    reviewerComment: a.reviewerComment,
    selfSubmittedAt: a.selfSubmittedAt ?? null,
    signedAt: a.signedAt ?? null,
    acknowledgedAt: a.acknowledgedAt ?? null,
    pip: { active: Boolean(a.pip?.active), startedAt: a.pip?.startedAt ?? null, weeks: a.pip?.weeks ?? A.pipWeeks, notes: a.pip?.notes ?? '' },
    createdAt: a.createdAt,
  };
}

/** Performance reviews (Module 12). */
export function createAppraisalService() {
  async function load(user, id, filter = {}) {
    const a = await populate(Appraisal.findOne({ _id: id, company: user.company._id, ...filter }));
    if (!a) throw AppError.notFound('APPRAISAL_NOT_FOUND', 'That review was not found.');
    return a;
  }

  /** The detail view: the review, the employee's score history and where the cycle is up to. */
  async function detail(user, a) {
    const history = await Appraisal.find({ company: user.company._id, employee: a.employee._id, status: { $in: ['signed', 'acknowledged'] }, _id: { $ne: a._id } })
      .sort({ signedAt: -1 })
      .limit(5)
      .lean();
    return {
      ...present(a),
      history: history.reverse().map((h) => ({ cycle: h.cycle, overall: h.overall })),
    };
  }

  const isSigned = (a) => a.status === 'signed' || a.status === 'acknowledged';

  return {
    policy: () => ({ kpis: A.kpis, bands: A.bands, pipWeeks: A.pipWeeks }),

    async list(user) {
      const docs = await populate(Appraisal.find({ company: user.company._id }).sort({ updatedAt: -1 }).limit(100));
      return docs.map(present);
    },

    async get(user, id) {
      return detail(user, await load(user, id));
    },

    async create(user, { employee, cycle }) {
      const e = await User.findOne({ _id: employee, company: user.company._id, role: 'employee', isActive: true });
      if (!e) throw AppError.notFound('EMPLOYEE_NOT_FOUND', 'That employee was not found.');
      if (await Appraisal.exists({ employee: e._id, status: { $in: ['self_assessment', 'review'] } })) {
        throw AppError.conflict('REVIEW_OPEN', `${nameOf(e)} already has a review in progress.`);
      }
      const a = await Appraisal.create({ company: user.company._id, employee: e._id, reviewer: user._id, cycle, kpis: A.kpis.map((k) => ({ key: k.key, label: k.label, weight: k.weight })) });
      await notify([e._id], { title: 'Your review has started', body: `${cycle}: rate yourself on each goal in the portal.`, link: '/portal/me' });
      return detail(user, await load(user, a._id));
    },

    /** Reviewer scores (any time before signing). */
    async score(user, id, { scores = {}, reviewerComment }) {
      const a = await load(user, id);
      if (isSigned(a)) throw AppError.conflict('REVIEW_SIGNED', 'This review has been signed and can no longer change.');
      for (const k of a.kpis) if (scores[k.key] != null) k.score = scores[k.key];
      if (reviewerComment !== undefined) a.reviewerComment = reviewerComment;
      if (a.status === 'self_assessment' && a.kpis.some((k) => k.score != null)) a.status = 'review';
      await a.save();
      return detail(user, a);
    },

    /** Locks the score, band and bonus. The bonus is paid by the next pay run. */
    async sign(user, id) {
      const a = await load(user, id);
      if (isSigned(a)) throw AppError.conflict('REVIEW_SIGNED', 'This review is already signed.');
      const overall = weightedScore(a.kpis);
      if (overall == null) throw AppError.badRequest('REVIEW_INCOMPLETE', 'Score every goal before signing.');
      const band = bandFor(overall);
      Object.assign(a, { status: 'signed', overall, band: band.label, bonusMultiplier: band.bonusMultiplier, signedAt: new Date() });
      await a.save();
      await notify([a.employee._id], { title: 'Your review is ready', body: `${a.cycle}: ${band.label} (${overall.toFixed(2)} / 5). Read and acknowledge it in the portal.`, link: '/portal/me' });
      return detail(user, a);
    },

    async setPip(user, id, { active, notes, weeks }) {
      const a = await load(user, id);
      a.pip = {
        active,
        startedAt: active ? (a.pip?.active ? a.pip.startedAt : new Date()) : null,
        weeks: weeks ?? a.pip?.weeks ?? A.pipWeeks,
        notes: notes ?? a.pip?.notes ?? '',
      };
      await a.save();
      return detail(user, a);
    },

    async remove(user, id) {
      const a = await load(user, id);
      if (isSigned(a)) throw AppError.conflict('REVIEW_SIGNED', 'Signed reviews are kept for the record.');
      await a.deleteOne();
    },

    // --- Employee portal ---
    async mine(user) {
      const docs = await populate(Appraisal.find({ employee: user._id }).sort({ createdAt: -1 }).limit(10));
      // Employees don't see a PIP note or reviewer scores until the review is signed.
      return docs.map((a) => {
        const p = present(a);
        if (!isSigned(a)) return { ...p, kpis: p.kpis.map((k) => ({ ...k, score: null })), overall: null, band: null, reviewerComment: '', pip: { ...p.pip, notes: '' } };
        return p;
      });
    },

    async selfAssess(user, id, { scores, comment = '' }) {
      const a = await load(user, id, { employee: user._id });
      if (a.status !== 'self_assessment') throw AppError.conflict('SELF_ASSESSMENT_CLOSED', 'Your self-assessment has already been submitted.');
      const missing = a.kpis.filter((k) => scores[k.key] == null);
      if (missing.length) throw AppError.badRequest('VALIDATION_ERROR', 'Rate every goal.', Object.fromEntries(missing.map((k) => [`scores.${k.key}`, 'Choose a rating.'])));
      for (const k of a.kpis) k.self = scores[k.key];
      Object.assign(a, { employeeComment: comment, selfSubmittedAt: new Date(), status: 'review' });
      await a.save();
      await notify([a.reviewer._id], { title: 'Self-assessment submitted', body: `${nameOf(a.employee)} · ${a.cycle}`, link: '/appraisals' });
      const [mine] = (await this.mine(user)).filter((x) => x.id === String(a._id));
      return mine;
    },

    async acknowledge(user, id) {
      const a = await load(user, id, { employee: user._id, status: 'signed' });
      Object.assign(a, { status: 'acknowledged', acknowledgedAt: new Date() });
      await a.save();
      await notify([a.reviewer._id], { title: 'Review acknowledged', body: `${nameOf(a.employee)} signed their ${a.cycle} review.`, link: '/appraisals' });
      return present(a);
    },
  };
}
