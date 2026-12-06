// "Lær skak": læringssti med niveauer, kurser og lektioner + bibliotek med søgning.

import { h, mount, clear, debounce } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/ui.js';
import { LEVELS, COURSES, LESSONS, lessonById, courseById, lessonsOf } from '../data/lessons.js';
import { db, logActivity } from '../storage.js';
import { checkBadges } from '../profile/records.js';
import { LessonPlayer } from '../learn/lesson-player.js';
import { play } from '../ui/sound.js';

async function progress() {
  const rows = await db.getAll('lessons');
  return new Map(rows.map((r) => [r.id, r]));
}

/** Er lektionen låst op? Første lektion i hvert niveau ≤ næste ufuldførte niveau er åben. */
function unlockedSet(done) {
  const open = new Set();
  for (const c of COURSES) {
    const list = lessonsOf(c.id);
    // Et kursus åbnes, når alle kurser på lavere niveauer er gennemført – eller hvis man selv vælger det i biblioteket.
    let prevDone = true;
    for (const l of list) {
      if (prevDone) open.add(l.id);
      prevDone = done.get(l.id)?.done;
    }
  }
  return open;
}

export function nextLesson(done) {
  for (const lv of LEVELS) {
    for (const c of COURSES.filter((x) => x.level === lv.id)) {
      const l = lessonsOf(c.id).find((x) => !done.get(x.id)?.done);
      if (l) return l;
    }
  }
  return null;
}

export default {
  title: 'Lær skak',
  wide: false,
  async render(root, params, { go }) {
    if (params.lesson) {
      const lesson = lessonById(params.lesson);
      if (lesson) return runLesson(root, lesson, go);
    }
    const done = await progress();
    const open = unlockedSet(done);
    const next = nextLesson(done);
    const totalDone = LESSONS.filter((l) => done.get(l.id)?.done).length;

    const lessonRow = (l) => {
      const d = done.get(l.id)?.done;
      const locked = !open.has(l.id) && !d;
      return h('a', {
        class: `lesson-row ${d ? 'done' : ''} ${locked ? 'locked' : ''}`, href: `#/learn?lesson=${l.id}`,
        title: locked ? 'Gennemfør den forrige lektion først – eller åbn den alligevel' : l.title,
      }, h('span', { class: 'lesson-ic' }, icon(d ? 'check' : locked ? 'lock' : 'play', { size: 16 })),
      h('span', { class: 'grow' }, l.title), h('span', { class: 'small faint' }, `${l.minutes} min`));
    };

    const path = h('div', { class: 'stack' });
    for (const lv of LEVELS) {
      const courses = COURSES.filter((c) => c.level === lv.id);
      const all = courses.flatMap((c) => lessonsOf(c.id));
      const n = all.filter((l) => done.get(l.id)?.done).length;
      path.append(h('section', { class: 'card level-card' },
        h('div', { class: 'row between' }, h('div', {}, h('span', { class: 'chip green' }, `Niveau ${lv.id}`), h('h2', { style: { marginTop: '6px' } }, lv.name), h('p', { class: 'muted small' }, lv.desc)),
          h('div', { class: 'level-progress' }, h('b', {}, `${n}/${all.length}`), h('div', { class: 'progress', style: { width: '120px' } }, h('i', { style: { width: `${all.length ? (n / all.length) * 100 : 0}%` } })))),
        h('div', { class: 'grid grid-2', style: { marginTop: '12px' } }, courses.map((c) => {
          const list = lessonsOf(c.id);
          const cd = list.filter((l) => done.get(l.id)?.done).length;
          return h('div', { class: 'course' },
            h('div', { class: 'row between' }, h('h3', {}, c.title), h('span', { class: 'chip' }, c.topic)),
            h('p', { class: 'small faint' }, `${c.desc} · ${cd}/${list.length} gennemført`),
            h('div', { class: 'lesson-list' }, list.map(lessonRow)));
        }))));
    }

    // Bibliotek
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Søg i lektioner …', 'aria-label': 'Søg i lektioner' });
    const levelSel = h('select', { class: 'input', 'aria-label': 'Niveau' }, h('option', { value: '' }, 'Alle niveauer'), LEVELS.map((l) => h('option', { value: l.id }, l.name)));
    const topics = [...new Set(COURSES.map((c) => c.topic))];
    const topicSel = h('select', { class: 'input', 'aria-label': 'Emne' }, h('option', { value: '' }, 'Alle emner'), topics.map((t) => h('option', { value: t }, t)));
    const doneSel = h('select', { class: 'input', 'aria-label': 'Status' }, h('option', { value: '' }, 'Alle'), h('option', { value: 'done' }, 'Gennemført'), h('option', { value: 'todo' }, 'Ikke gennemført'));
    const libList = h('div', { class: 'lesson-list lib' });
    const filter = () => {
      const q = search.value.trim().toLowerCase();
      clear(libList);
      const rows = LESSONS.filter((l) => {
        const c = courseById(l.course);
        if (levelSel.value && String(c.level) !== levelSel.value) return false;
        if (topicSel.value && c.topic !== topicSel.value) return false;
        const d = !!done.get(l.id)?.done;
        if (doneSel.value === 'done' && !d) return false;
        if (doneSel.value === 'todo' && d) return false;
        if (q && !`${l.title} ${c.title} ${c.topic}`.toLowerCase().includes(q)) return false;
        return true;
      });
      if (!rows.length) libList.append(h('p', { class: 'muted' }, 'Ingen lektioner matcher.'));
      for (const l of rows) {
        const c = courseById(l.course);
        const d = done.get(l.id)?.done;
        libList.append(h('a', { class: `lesson-row ${d ? 'done' : ''}`, href: `#/learn?lesson=${l.id}` },
          h('span', { class: 'lesson-ic' }, icon(d ? 'check' : 'play', { size: 16 })), h('span', { class: 'grow' }, l.title),
          h('span', { class: 'chip' }, c.topic), h('span', { class: 'small faint' }, `Niveau ${c.level}`)));
      }
    };
    for (const el of [levelSel, topicSel, doneSel]) el.addEventListener('change', filter);
    search.addEventListener('input', debounce(filter, 120));
    filter();

    mount(root,
      h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Lær skak'), h('p', {}, `${LESSONS.length} interaktive lektioner · ${totalDone} gennemført`))),
      next ? h('div', { class: 'card next-lesson row between' },
        h('div', { class: 'row' }, h('span', { class: 'card-icon' }, icon('grad', { size: 26 })),
          h('div', {}, h('div', { class: 'small faint' }, 'Næste anbefalede lektion'), h('h2', {}, next.title), h('div', { class: 'small muted' }, courseById(next.course).title))),
        h('a', { class: 'btn btn-primary btn-lg', href: `#/learn?lesson=${next.id}` }, icon('play'), totalDone ? 'Fortsæt' : 'Start'))
        : h('div', { class: 'notice' }, icon('trophy'), h('div', {}, h('b', {}, 'Du har gennemført alle lektioner! '), 'Øv videre med opgaver og træning.')),
      h('h2', { class: 'section' }, 'Læringssti'), path,
      h('section', { class: 'section card' }, h('h2', {}, 'Lektionsbibliotek'),
        h('div', { class: 'grid grid-4 lib-filters', style: { margin: '12px 0' } }, search, levelSel, topicSel, doneSel), libList));
    return null;
  },
};

function runLesson(root, lesson, go) {
  const course = courseById(lesson.course);
  const player = new LessonPlayer(root, lesson, {
    onExit: () => go('learn'),
    onFinish: async ({ mistakes }) => {
      const prev = await db.get('lessons', lesson.id);
      await db.put('lessons', { id: lesson.id, done: true, doneAt: Date.now(), mistakes: Math.min(mistakes, prev?.mistakes ?? 99), course: lesson.course });
      await logActivity('lessons', { title: `Lektion: ${lesson.title}`, sub: course.title, link: `#/learn?lesson=${lesson.id}` });
      const all = await progress();
      const courseDone = lessonsOf(course.id).every((l) => all.get(l.id)?.done);
      if (courseDone) {
        const list = await db.meta('coursesDone', []);
        if (!list.includes(course.id)) {
          list.push(course.id);
          await db.setMeta('coursesDone', list);
        }
      }
      await checkBadges();
      play('win');
      const next = nextLesson(all);
      const inCourse = lessonsOf(course.id).find((l) => !all.get(l.id)?.done);
      const target = inCourse || next;
      openModal({
        title: courseDone ? 'Kursus gennemført!' : 'Lektion gennemført!',
        content: h('div', { class: 'result-card' }, icon(courseDone ? 'trophy' : 'check', { size: 48 }),
          h('div', { class: 'res-title' }, lesson.title),
          h('p', { class: 'muted' }, mistakes === 0 ? 'Fejlfrit – flot!' : `Du lavede ${mistakes} fejl undervejs. Det er sådan, man lærer.`),
          courseDone ? h('p', {}, `Du har gennemført kurset "${course.title}".`) : null),
        actions: [
          { label: 'Til oversigten', onClick: () => go('learn') },
          target ? { label: `Næste: ${target.title}`, kind: 'primary', onClick: () => go(`learn?lesson=${target.id}`) } : { label: 'Løs opgaver', kind: 'primary', onClick: () => go('puzzles') },
        ],
      });
    },
  });
  return () => player.destroy();
}
