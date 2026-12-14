import { must } from '../../harness/seedapi.mjs';

/**
 * E-learning courses and their learners. Natural key: the exact title.
 * Additive: creates a missing course (with its chapters and contents) and enrols the missing learners. An existing
 * course is never edited nor deleted, and a learner is never unenrolled.
 * The administrator sees every course in the catalogue; a non-administrator only sees the courses they are enrolled
 * in, hence the enrolment of the learners.
 */
export const name = 'courses';

const sameTitle = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Body of `POST /elearning/admin/courses`: chapter and content ids are required by the contract but not kept. */
export function courseBody(item) {
  const chapters = (item.chapters ?? []).map((chapter, c) => ({
    id: `new-${c + 1}`,
    title: chapter.title,
    ...(chapter.description ? { description: chapter.description } : {}),
    contents: (chapter.contents ?? []).map((content, i) => ({
      id: `new-${c + 1}-${i + 1}`,
      title: content.title,
      type: content.type,
      ...(content.description ? { description: content.description } : {}),
      ...(content.duration ? { duration: content.duration } : {}),
      ...(content.href ? { href: content.href } : {}),
      required: content.required ?? true,
    })),
  }));
  return {
    title: item.title,
    description: item.description ?? '',
    ...(item.category ? { category: item.category } : {}),
    level: item.level ?? 'beginner',
    mandatory: item.mandatory ?? false,
    source: 'internal',
    ...(item.instructor ? { instructor: item.instructor } : {}),
    details: { title: item.title, description: item.description ?? '', chapters },
  };
}

export async function sync(ctx, items, { dryRun }) {
  const report = [];
  if (!items.length) return report;
  const catalog = async () => (await must('GET', '/elearning/catalog', undefined, [200]))?.catalog?.courses ?? [];
  let courses = await catalog();
  for (const item of items) {
    let course = courses.find((c) => sameTitle(c.title ?? '', item.title));
    if (!course) {
      report.push({ op: 'create', key: item.title });
      if (!dryRun) {
        const created = await must('POST', '/elearning/admin/courses', courseBody(item), [200, 201]);
        courses = await catalog();
        course = courses.find((c) => String(c.id) === String(created?.id)) ?? courses.find((c) => sameTitle(c.title ?? '', item.title));
        if (!course) throw new Error(`Cours créé mais introuvable au catalogue: ${item.title}`);
      }
    } else {
      report.push({ op: 'ok', key: item.title });
    }
    const enrolled = course
      ? new Set(((await must('GET', `/elearning/admin/courses/${course.id}/learners?limit=200`, undefined, [200]))?.learners ?? []).map((l) => String(l.userId)))
      : new Set();
    const missing = [];
    for (const key of item.learners ?? []) {
      const user = ctx.users?.get(key);
      if (!user) { report.push({ op: 'warn', key: item.title, detail: `apprenant inconnu du seed: ${key}` }); continue; }
      if (user.id !== null && enrolled.has(String(user.id))) continue;
      report.push({ op: 'update', key: item.title, detail: `+ apprenant ${key}` });
      if (user.id !== null) missing.push(String(user.id));
    }
    if (dryRun || !course || !missing.length) continue;
    const res = await must('POST', `/elearning/admin/courses/${course.id}/learners`, { userIds: missing }, [200, 201]);
    if (res?.failed?.length) report.push({ op: 'warn', key: item.title, detail: `inscription refusée pour ${res.failed.length} apprenant(s)` });
  }
  return report;
}
