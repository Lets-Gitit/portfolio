// 포트폴리오 페이지(index.html) — 아래로 읽는 한 페이지 + A4 인쇄(제출 PDF)
//   순서: 첫 화면 판(이름·직무·한 줄 정체성·연락처) → 학력 및 활동 → 기술 스택 → 자기소개 → 프로젝트마다 소개 + 기능 소개 → 연락처. 프로젝트 카드는 projects.html
//   기능 소개: 화면(그 기능 절의 이미지 highlights[].image만)은 왼쪽에 모으고, 기능 설명과 [슬라이드 열기]는 오른쪽 목록에 한 열로 맞춤
//   모든 글은 data/portfolio.json·data/projects/*.json 값 그대로입니다. 절 이름·버튼 같은 UI 문구는 문구 표(PF.t, assets/strings.js + theme/strings.tsv)에서 옵니다.
//   주소: #<절 id>(cover · intro · stack · p-<폴더> · p-<폴더>-core · glance · contact). 예전 포트폴리오 슬라이드 주소(#s=<장면 id> · #<번호>)는 같은 절로 넘깁니다.
//   점검: PFPage.whenReady() → PFPage.report() · ?pf-audit=1이면 #pf-audit에 report()의 base64 JSON(headless용, 슬라이드와 같은 형식)
(() => {
  const root = document.getElementById('app');
  const html = document.documentElement;
  const { esc, inline, isUrl, shortUrl, link, t } = PF;
  const T = (k, v) => esc(t(k, v));                                    // HTML에 넣는 문구
  const pad2 = (n) => String(n).padStart(2, '0');
  const info = { errors: [], sections: [], projects: 0 };
  html.dataset.pfReady = 'no';
  // 처음 주소로 도착한 절, 또는 새로고침 전 스크롤 위치. 글꼴·그림이 늦게 와 위치가 밀리면 settle()에서 한 번 더 맞춤(그사이 사용자가 움직이지 않았을 때만)
  let arrived = '', restoreY = null, userMoved = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, () => { userMoved = true; }, { once: true, passive: true }));
  const POS = `pf-portfolio-y:${location.pathname}`;                 // 새로고침해도 읽던 곳으로(내용을 늦게 그려 브라우저가 스스로 되돌리지 못함)
  try { history.scrollRestoration = 'manual'; } catch { /* 그대로 */ }
  addEventListener('pagehide', () => { try { sessionStorage.setItem(POS, String(Math.round(scrollY))); } catch { /* 저장소 막힘 */ } });
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  window.PFPage = { whenReady: () => ready, report };

  start().catch((err) => {
    info.errors.push(String(err && err.stack || err));
    PF.notice(root, '페이지를 그리지 못했습니다', `<p>${esc(err && err.message || err)}</p>`);
  }).finally(settle);

  async function start() {
    if (PF.guardFileProtocol(root)) { info.errors.push('file:// — 로컬 서버로 열어야 합니다'); return; }
    let pf;
    const strings = PF.loadStrings();                                   // 실패해도 기본 문구(던지지 않음)
    try { pf = await PF.loadJSON('data/portfolio.json'); }
    catch (err) { info.errors.push(`data/portfolio.json: ${err && err.message || err}`); PF.noData(root, err); return; }
    PF.applyTheme(pf.settings?.accent);
    const projects = (await Promise.all((pf.projects || []).map((id) => PF.loadJSON(`data/projects/${encodeURIComponent(id)}.json`)
      .catch((err) => {                                                 // 그 프로젝트만 빼고 그리되, 점검(report().errors)에는 남김 — 조용히 사라지지 않게
        console.warn('[portfolio] 프로젝트 데이터 없음:', err.message);
        info.errors.push(`data/projects/${id}.json: ${err && err.message || err}`);
        return null;
      })))).filter(Boolean);
    await strings;
    render(pf, projects);
    bind();
    arrived = go(projects);                                            // 내용을 그린 뒤라 브라우저가 처음 주소의 절로 스스로 가지 못함
    if (!arrived && performance.getEntriesByType?.('navigation')[0]?.type === 'reload') {
      try { restoreY = +sessionStorage.getItem(POS) || null; } catch { /* 저장소 막힘 */ }
      if (restoreY) scrollTo({ top: restoreY, behavior: 'instant' });
    }
    addEventListener('hashchange', () => go(projects));                // 같은 페이지에서 예전 주소(#s=…)를 붙여 넣은 경우
  }

  function go(projects) {
    const want = legacyTarget(projects);
    const el = want && document.getElementById(want);
    // 프로젝트 절은 projects.html로 옮김: 예전 주소 index.html#p-<폴더>(-core)는 그 프로젝트 페이지로
    const moved = !el && document.body.dataset.view !== 'projects' && /^p-(.+?)(-core)?$/.exec(want || '');
    if (moved && projects.some((p) => p.id === moved[1])) { location.replace(`projects.html?p=${encodeURIComponent(moved[1])}${moved[2] ? `#p-${encodeURIComponent(moved[1])}-core` : ''}`); return want; }
    if (!el) return '';
    if (location.hash !== `#${encodeURIComponent(want)}`) try { history.replaceState(null, '', `${location.pathname}${location.search}#${encodeURIComponent(want)}`); } catch { /* 그대로 */ }
    el.scrollIntoView({ behavior: 'instant', block: 'start' });        // 부드러운 스크롤은 가려진 창에서 멈춤 → 바로 이동
    return want;
  }

  // 예전 포트폴리오 슬라이드의 주소(#s=<장면 id> · #<번호> · #s-<번호> · 옛 랜딩 #skills 등) → 이 페이지의 절 id. 지금 주소가 절 id 그대로여도 돌려줌(그리고 나서 그 절로 스크롤)
  //   번호는 실제로 그린 절의 차례(예전 슬라이드도 그린 장면만 셈. 나뉜 장면 stack-2·glance-2는 이제 한 절). #0·#-3 → 첫 절, #99 → 마지막 절(슬라이드 키트와 같은 규칙)
  function legacyTarget(projects) {
    let h = location.hash.slice(1);
    try { h = decodeURIComponent(h); } catch { /* 그대로 */ }
    if (!h) return '';
    const nth = (n) => info.sections[Math.max(1, Math.min(info.sections.length, n)) - 1] || '';
    if (/^-?\d+$/.test(h)) return nth(+h);
    const m = /^s=(.+)$/.exec(h);
    if (m) h = m[1].replace(/^(stack|glance)-\d+$/, '$1');
    const sn = /^s-(\d+)$/.exec(h);
    if (sn) return nth(+sn[1]);
    return { skills: 'stack', projects: projects[0] ? `p-${projects[0].id}` : '', summary: 'glance' }[h] ?? h;
  }

  function render(pf, projects) {
    const prof = pf.profile || {};
    const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
    const nameT = prof.name || t('name.portfolio');
    document.title = `${prof.name ? prof.name + ' · ' : ''}${t('name.portfolio')}`;
    document.querySelector('.skip-link')?.replaceChildren(t('ui.skip'));
    const total = pad2(projects.length);
    const btn = (href, label, kind, cls = 'btn') => link({ href, label, kind, cls });
    const profLinks = (prof.links || []).filter((l) => isUrl(l.url));
    // 인쇄(PDF)에서는 버튼 대신 칠 수 있는 주소를 보여 줌. rows: [이름, 보이는 주소, 링크, 종류] — PDF에서는 눌러도 열림(링크 규칙은 PF.link 그대로, ↗는 인쇄에서 숨김)
    const printUrls = (rows) => rows.length ? `<dl class="print-only purls">${rows.map(([k, u, href, kind]) => `<div><dt>${esc(k)}</dt><dd class="url">${href
      ? link({ href, label: esc(u), kind }) : esc(u)}</dd></div>`).join('')}</dl>` : '';
    const sec = (id, eyebrow, title, right, body, cls = '') => `<section id="${esc(id)}" class="sec${cls ? ' ' + cls : ''}"><div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(title)}</h2></div>${right ? `<p class="sec-r">${esc(right)}</p>` : ''}</div>${body}</div></section>`;
    const out = [];

    // 두 페이지가 이 렌더러를 함께 씀: index.html = 첫 화면 판 → 학력 및 활동 → 프로젝트 카드 → 기술 스택 → 자기소개 → 연락처
    //                                projects.html?p=<폴더>(<body data-view="projects">) = 그 프로젝트의 소개 + 기능 소개(p가 없으면 모든 프로젝트를 차례로)
    const VIEW = document.body.dataset.view || 'main';
    const HOME = 'index.html', DETAIL = 'projects.html';
    // 위 막대: 페이지 사이 이동만 — 메인(index.html) · 프로젝트(projects.html), 지금 페이지는 표시
    const pageNav = (cur) => `<nav aria-label="페이지 이동"><ul>${[['main', HOME, '메인'], ['projects', DETAIL, '프로젝트']]
      .map(([k, href, label]) => `<li><a href="${href}"${k === cur ? ' aria-current="page"' : ''}>${label}</a></li>`).join('')}</ul></nav>`;
    const rs = pf.resume || {};
    const facts = rs.facts || [];
    const acts = rs.activities || [];
    const tel = (n) => `tel:${String(n).replace(/[^\d+]/g, '')}`;

    // 프로젝트 카드(cards[] 순서, 없으면 projects 순서): 대표 이미지 · 제목 · 꼬리표(형식·인원·기간) · 내 역할 · 핵심 기술. empty = 자리만
    const cards = (pf.cards || projects.map((p) => ({ project: p.id }))).filter((c) => c.empty || byId[c.project]);
    const cardList = `<ul class="pcards">${cards.map((c) => {
      if (c.empty) return `<li class="pc-empty" aria-hidden="true"><div></div></li>`;
      const p = byId[c.project];
      return `<li><a href="${DETAIL}?p=${encodeURIComponent(p.id)}">
        <div class="pc-im">${p.cover ? `<img src="${esc(PF.srcPath(p.id, p.cover))}" alt="">` : ''}</div>
        <div class="pc-b"><p class="pc-t">${esc(p.title)}</p>
          ${(c.tags || []).length ? `<ul class="pc-tags">${c.tags.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="pc-m">${esc(PF.teamLabel(p.team))}</p>`}
          ${c.role ? `<p class="pc-r">${inline(c.role)}</p>` : ''}
          ${(c.tech || []).length ? `<ul class="pc-tech">${c.tech.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div></a></li>`;
    }).join('')}</ul>`;

    if (VIEW === 'projects') {
      // 프로젝트 페이지: 언제나 프로젝트 하나(?p= 없으면 첫 프로젝트). 맨 위 프로젝트 목록 탭 · 화면 세로 가운데 양옆 ‹ › · 맨 아래 이전/다음 · 키보드 ← →
      const want = new URLSearchParams(location.search).get('p');
      const cur = (want && byId[want]) || projects[0];
      if (cur && want !== cur.id) try { history.replaceState(null, '', `${location.pathname}?p=${encodeURIComponent(cur.id)}${location.hash}`); } catch { /* 그대로 */ }
      const list = cur ? [cur] : [];
      const one = list.length === 1 && projects.length > 1;
      document.title = `${cur ? cur.title + ' · ' : ''}${prof.name ? prof.name + ' · ' : ''}프로젝트`;
      const body = list.map((p) => {
        const j = projects.indexOf(p);
        return sec(`p-${p.id}`, t('page.project-no', { no: pad2(j + 1), total }), p.title, PF.teamLabel(p.team), projectIntro(p, btn, printUrls) + features(p), 'proj');
      }).join('');
      const url = (p) => `${DETAIL}?p=${encodeURIComponent(p.id)}`;
      const j = projects.indexOf(cur), prev = projects[j - 1], next = projects[j + 1];
      const arrow = (p, dir) => p
        ? `<a class="pt-arr ${dir}" href="${url(p)}" aria-label="${dir === 'prev' ? '이전' : '다음'} 프로젝트: ${esc(p.title)}" title="${esc(p.title)}">${dir === 'prev' ? '‹' : '›'}</a>`
        : `<span class="pt-arr ${dir} off" aria-hidden="true">${dir === 'prev' ? '‹' : '›'}</span>`;
      const tabs = one ? `<nav class="ptabs no-print" aria-label="프로젝트 목록"><div class="wrap">
          <ol>${projects.map((p, i) => `<li><a href="${url(p)}"${p === cur ? ' aria-current="page"' : ''}><span class="n">${pad2(i + 1)}</span>${esc(p.title)}</a></li>`).join('')}</ol></div></nav>` : '';
      const sides = one ? `<div class="pside no-print">${arrow(prev, 'prev')}${arrow(next, 'next')}</div>` : '';
      let pager = '';
      if (one) {
        pager = `<nav class="pager no-print wrap" aria-label="이전 · 다음 프로젝트">${prev ? `<a href="${url(prev)}">← ${esc(prev.title)}</a>` : '<span></span>'}
          <a href="${HOME}#glance">프로젝트 목록</a>${next ? `<a href="${url(next)}">${esc(next.title)} →</a>` : '<span></span>'}</nav>`;
        addEventListener('keydown', (e) => {
          if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
          const to = e.key === 'ArrowLeft' ? prev : e.key === 'ArrowRight' ? next : null;
          if (to) location.href = url(to);
        });
      }
      root.innerHTML = `<header class="top no-print"><div class="wrap top-in">
          <a class="top-name" href="${HOME}">${esc(nameT)}</a>
          ${pageNav('projects')}
          <button type="button" class="btn primary pdf" data-pdf>${T('ui.pdf')}</button></div></header>
        <main id="main" class="detail-page">${tabs}${body}${pager}</main>${sides}`;
      root.querySelectorAll('img').forEach((i) => { if (!i.hasAttribute('loading')) i.loading = 'lazy'; i.decoding = 'async'; });
      info.sections = list.map((p) => `p-${p.id}`);
      info.projects = list.length;
      return;
    }

    // ① 첫 화면 판: 왼쪽 이름 · 직무(영문) · 한 줄 정체성 · [프로젝트 둘러보기] + 이메일 · 전화 · GitHub / 오른쪽 밝은 곡선 칸에 사진
    const photo = prof.photo ? `<img class="hero-ph" src="${esc(PF.encodePath(prof.photo))}" alt="${esc(nameT)} 프로필 사진">` : '';
    const contacts = [
      prof.email && link({ href: `mailto:${prof.email}`, label: esc(prof.email), kind: 'mail', cls: 'bn-lk' }),
      prof.phone && `<a class="bn-lk" href="${esc(tel(prof.phone))}">${esc(prof.phone)}</a>`,
      isUrl(prof.github) && link({ href: prof.github, label: 'GitHub', cls: 'bn-lk' }),
      ...profLinks.map((l) => link({ href: l.url, label: esc(l.label), cls: 'bn-lk' })),
    ].filter(Boolean);
    out.push(`<section id="cover" class="hero home"><div class="wrap"><div class="banner${photo ? '' : ' nophoto'}">
      <div class="bn-l">
        <h1>${esc(nameT)}</h1>
        ${prof.role ? `<p class="bn-role" lang="en">${esc(prof.role)}</p>` : ''}
        ${prof.headline ? `<p class="headline">${inline(prof.headline)}</p>` : ''}
        <div class="bn-act">${projects.length ? `<a class="btn primary no-print" href="#glance">프로젝트 둘러보기 →</a>` : ''}${contacts.join('')}</div>
      </div>${photo ? `<div class="bn-r">${photo}</div>` : ''}
    </div></div></section>`);

    // ② 학력 및 활동: 왼쪽 학력·장학 및 수상·자격·교육(resume.facts, 한 줄에 하나, **글자**는 강조) / 오른쪽 활동(resume.activities)
    const fxG = (g) => `<div class="fx-g"><h3>${esc(g.name)}</h3><ul>${(g.items || []).map((it) => `<li><span class="fx-t">${inline(it.title).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')}</span>${it.sub ? `<span class="fx-s">${inline(it.sub)}</span>` : ''}${(it.details || []).length ? `<ul class="tl-d fx-d">${it.details.map((d) => `<li>${inline(d)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul></div>`;
    const actHtml = acts.length ? `<div id="activity" class="fx-g act"><h3>활동</h3><ol class="tl">${acts.map((it) => `<li>
      <p class="tl-p">${esc(it.period || '')}</p><div class="tl-b"><p class="tl-t">${inline(it.title)}</p>${it.sub ? `<p class="tl-s">${inline(it.sub)}</p>` : ''}
      ${(it.details || []).length ? `<ul class="tl-d">${it.details.map((d) => `<li>${inline(d)}</li>`).join('')}</ul>` : ''}</div></li>`).join('')}</ol></div>` : '';
    if (facts.length || acts.length) out.push(sec('resume', 'BACKGROUND', '학력 및 활동', '',
      `<div class="fx">${facts.length ? `<div class="fx-c">${facts.map(fxG).join('')}</div>` : ''}${actHtml ? `<div class="fx-c">${actHtml}</div>` : ''}</div>`, 'compact'));

    // ②-2 프로젝트 카드: 누르면 projects.html?p=<폴더>(그 프로젝트의 소개 + 기능 소개)
    // 카드 아래 안내: 화면에서는 마우스 효과로 알 수 있지만 PDF에서는 모르므로 글로 알림(인쇄에는 웹 주소도)
    const cardNote = `<p class="pc-note">카드를 누르면 프로젝트 상세 설명 웹 페이지로 이동합니다.<span class="pc-url"> · <span class="url">${esc(PF.visibleUrl(DETAIL))}</span></span></p>`;
    if (cards.length) out.push(sec('glance', 'PROJECTS', '프로젝트', `${projects.length}개`, cardList + cardNote, 'band compact'));

    // ③ 기술 스택: 묶음마다 핵심 기술(아이콘 + 이름) 아래에 딸린 기술(sub)을 작은 글씨로
    const ICON = {
      unity: 'devicon:unity/unity-original', 'c#': 'devicon:csharp/csharp-original', 'asp.net core': 'devicon:dotnetcore/dotnetcore-original',
      git: 'devicon:git/git-original', notion: 'devicon:notion/notion-original', 'jetbrains rider': 'devicon:rider/rider-original',
      'unreal engine': 'devicon:unrealengine/unrealengine-original', 'c/c++': 'devicon:cplusplus/cplusplus-original', asana: 'si:asana', perforce: 'si:perforce', 'claude code': 'si:claude', codex: 'si9:openai', chatgpt: 'si9:openai',   // OpenAI 로고는 지금 Simple Icons에서 빠져 9.21.0판에서 받음
    };
    const iconUrl = (name) => {
      const k = ICON[String(name).toLowerCase()];
      if (!k) return '';
      const [src, path] = k.split(':');
      if (src === 'si9') return `https://cdn.jsdelivr.net/npm/simple-icons@9.21.0/icons/${path}.svg`;
      return src === 'si' ? `https://cdn.simpleicons.org/${path}` : `https://cdn.jsdelivr.net/gh/devicons/devicon@v2.16.0/icons/${path}.svg`;
    };
    const groups = pf.stackGroups || [];
    const tiles = groups.length ? `<ul class="stk">${groups.map((g) => `<li class="stk-g"><p class="k">${esc(g.name)}</p><ul>${(g.items || []).map((it) => {
      const s = typeof it === 'string' ? { name: it } : it;
      const ic = iconUrl(s.name);
      return `<li><span class="stk-n1">${ic ? `<img class="stk-ic" src="${esc(ic)}" alt="" width="20" height="20">` : `<span class="stk-ic stk-ic0" aria-hidden="true">${esc(s.name.slice(0, 1))}</span>`}<b>${esc(s.name)}</b></span>${(s.sub || []).length ? `<span class="stk-sub">${s.sub.map(esc).join(' · ')}</span>` : ''}</li>`;
    }).join('')}</ul></li>`).join('')}</ul>` : '';
    // 다뤄 본 기술(stackTried): 주력은 아니지만 써 본 것 — 카드 아래 한 줄, 작고 흐리게
    const tried = (pf.stackTried || []).map((it) => (typeof it === 'string' ? { name: it } : it));
    const triedRow = tried.length ? `<div class="stk-tried"><p class="k">다뤄 본 기술</p><ul>${tried.map((s) => {
      const ic = iconUrl(s.name);
      return `<li>${ic ? `<img class="stk-ic" src="${esc(ic)}" alt="" width="16" height="16">` : ''}<span>${esc(s.name)}</span>${(s.sub || []).length ? `<small>${s.sub.map(esc).join(' · ')}</small>` : ''}</li>`;
    }).join('')}</ul></div>` : '';
    if (tiles || triedRow) out.push(sec('stack', t('en.skills'), t('page.stack'), '', tiles + triedRow, 'compact'));

    // ④ 자기소개(profile.about[] 그대로)
    // 머리말(profile.intro) 아래 항목마다 한 줄: 왼쪽 제목 / 오른쪽 본문(profile.about[]). 항목이 없으면 머리말만
    const paras = (txt) => String(txt || '').split(/\n+/).filter((l) => l.trim()).map((l) => `<p>${inline(l)}</p>`).join('');
    const about = (prof.about || []).filter((a) => a.title || a.text);
    const aboutHtml = about.length ? `${prof.intro ? `<div class="ab-lead">${paras(prof.intro)}</div>` : ''}<ol class="ab-list">${about.map((a, i) => `<li><div class="ab-h"><span class="n">${pad2(i + 1)}</span><h3>${inline(a.title || '')}</h3></div><div class="ab-b">${paras(a.text)}</div></li>`).join('')}</ol>`
      : prof.intro ? `<div class="about">${paras(prof.intro)}</div>` : '';
    if (aboutHtml) out.push(sec('intro', 'ABOUT', '자기소개', '', aboutHtml, 'band compact'));


    // ⑥ 연락처: 한 줄 — 이름 · 이메일 · 전화 · GitHub(인쇄에서는 주소까지)
    const ctItems = [
      prof.email && link({ href: `mailto:${prof.email}`, label: esc(prof.email), kind: 'mail' }),
      prof.phone && `<a href="${esc(tel(prof.phone))}">${esc(prof.phone)}</a>`,
      isUrl(prof.github) && link({ href: prof.github, label: esc(shortUrl(prof.github)) }),
      ...profLinks.map((l) => link({ href: l.url, label: esc(l.label) })),
    ].filter(Boolean);
    out.push(`<footer id="contact" class="sec contact ct-line"><div class="wrap">
      <p class="ct-row"><b class="ct-name">${esc(nameT)}</b>${ctItems.map((x) => `<span>${x}</span>`).join('')}<span class="print-only"><span class="url">${esc(PF.visibleUrl(''))}</span></span></p>
    </div></footer>`);

    root.innerHTML = `<header class="top no-print"><div class="wrap top-in">
        <a class="top-name" href="#cover">${esc(nameT)}</a>
        ${pageNav('main')}
        <button type="button" class="btn primary pdf" data-pdf>${T('ui.pdf')}</button></div></header>
      <main id="main">${out.join('')}</main>`;
    root.querySelectorAll('img').forEach((i) => { if (!i.hasAttribute('loading')) i.loading = 'lazy'; i.decoding = 'async'; });
    info.sections = [...root.querySelectorAll('main > section[id], main > footer[id]')].map((s) => s.id);
    info.projects = projects.length;
  }

  // 프로젝트 소개: 대표 이미지 · 메타(장르·기간·인원·환경) · 내 역할 · 개발 의도 · 태그 · 링크
  function projectIntro(p, btn, printUrls) {
    const meta = (p.meta || []).map((m) => `<div><dt>${esc(m.label)}</dt><dd>${inline(m.value)}</dd></div>`);
    if (p.team?.role) meta.push(`<div class="wide"><dt>${T('name.role')}</dt><dd>${inline(p.team.role)}</dd></div>`);
    const extra = (p.links?.extra || []).filter((l) => isUrl(l.url));
    // 버튼 순서: 시연 영상(강조) → 프로젝트 상세 문서 → 슬라이드 → GitHub. 영상이 없으면 상세 문서가 강조
    const hasVideo = isUrl(p.links?.video);
    const btns = [hasVideo && btn(p.links.video, T('name.video'), 'external', 'btn primary'), btn(PF.docUrl(p.id), T('name.doc'), 'page', hasVideo ? undefined : 'btn primary'),
      btn(PF.projectUrl(p.id), T('name.deck'), 'page'), isUrl(p.links?.github) && btn(p.links.github, 'GitHub', 'external'),
      ...extra.map((l) => btn(l.url, esc(l.label), 'external'))].filter(Boolean);
    const urls = [hasVideo && [t('name.video'), shortUrl(p.links.video), p.links.video, 'external'], [t('name.doc'), PF.visibleUrl(PF.docUrl(p.id)), PF.docUrl(p.id), 'page'],
      [t('name.deck'), PF.visibleUrl(PF.projectUrl(p.id)), PF.projectUrl(p.id), 'page'], isUrl(p.links?.github) && ['GitHub', shortUrl(p.links.github), p.links.github, 'external'],
      ...extra.map((l) => [l.label, shortUrl(l.url), l.url, 'external'])].filter(Boolean);
    // 대표 이미지가 아직 없으면 같은 크기의 점선 자리(프로젝트 문서에 이미지를 넣고 다시 빌드하면 그 그림으로 바뀜)
    const cover = p.cover ? `<figure class="cover"><img src="${esc(PF.srcPath(p.id, p.cover))}" alt="${esc(p.title)} 대표 화면"></figure>`
      : `<figure class="cover cover-slot" aria-hidden="true"><span class="cs-k">${T('page.cover-slot')}</span></figure>`;
    return `${p.tagline ? `<p class="tagline">${inline(p.tagline)}</p>` : ''}
      <div class="pi">${cover}<div class="pi-r">
        ${meta.length ? `<dl class="meta">${meta.join('')}</dl>` : ''}
        ${p.intent?.text ? `<div class="intent"><p class="k">${T('name.intent')}</p><p>${inline(p.intent.text)}</p></div>` : ''}
        ${(p.tags || []).length ? `<ul class="tags">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        <div class="btns no-print">${btns.join('')}</div>${printUrls(urls)}</div></div>`;
  }

  // 기능 소개(같은 절 안, 소개 아래): 화면은 왼쪽(기능 번호와 함께), 기능 설명과 [슬라이드 열기]는 오른쪽 목록. 화면이 하나도 없으면 목록이 폭 전체
  // 예전 주소 #p-<폴더>-core는 이 묶음의 id로 남겨 그대로 열림
  function features(p) {
    const hl = (p.highlights || []).slice(0, 4);
    if (!hl.length) return '';
    const capText = (c) => (typeof c === 'string' ? c : c?.text || '');      // 그림 설명은 글 조각 또는 글자
    const shots = hl.map((h, i) => ({ h, i })).filter(({ h }) => h.image?.src);
    const tiles = shots.map(({ h, i }) => {
      const d = h.image.w && h.image.h ? ` width="${h.image.w}" height="${h.image.h}"` : '';
      return `<figure class="shot" data-fi="${i}"><div class="shot-m"><img src="${esc(PF.srcPath(p.id, h.image.src))}" alt="${esc(capText(h.image.caption) || h.title)}"${d}></div>
        <figcaption><span class="n">${pad2(i + 1)}</span><span>${inline(capText(h.image.caption) || h.title)}</span></figcaption></figure>`;
    }).join('');
    const rows = hl.map((h, i) => `<li data-fi="${i}"><div class="fr-t"><p class="fk">${T('en.feature')} ${pad2(i + 1)}</p><h3>${inline(h.title)}</h3>${h.what ? `<p>${inline(h.what)}</p>` : ''}</div>
      <div class="fr-a">${link({ href: PF.projectUrl(p.id, PF.deckSceneFor(p, h.section)), label: T('page.see-in-deck'), kind: 'page', cls: 'pill',
        attrs: `aria-label="${esc(PF.normTitle(h.title))} — ${T('page.see-in-deck')} (새 탭)"` })}</div></li>`).join('');
    return `<div id="p-${esc(p.id)}-core" class="pcore"><p class="eyebrow pc-h">${T('page.features')}</p>
      <div class="fe${shots.length ? '' : ' noshot'}" style="--shots:${shots.length}">${shots.length ? `<div class="shots">${tiles}</div>` : ''}
      <div class="fe-r"><ol class="flist">${rows}</ol></div></div></div>`;
  }

  // 화면과 설명 짝 강조(마우스·키보드 포커스) + [PDF로 저장]
  function bind() {
    const pair = (el, on) => {
      const item = el.closest('[data-fi]');
      const box = item?.closest('.fe');
      if (!box) return;
      box.querySelectorAll(`[data-fi="${item.dataset.fi}"]`).forEach((x) => x.classList.toggle('on', on));
    };
    root.addEventListener('mouseover', (e) => pair(e.target, true));
    root.addEventListener('mouseout', (e) => pair(e.target, false));
    root.addEventListener('focusin', (e) => pair(e.target, true));
    root.addEventListener('focusout', (e) => pair(e.target, false));
    root.querySelector('[data-pdf]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget, label = b.textContent;
      b.disabled = true; b.textContent = t('ui.preparing');
      await loadAll(15000);                                            // 아래쪽 그림까지 받은 뒤 인쇄(늦게 받는 그림은 PDF에서 빠짐)
      b.disabled = false; b.textContent = label;
      window.print();
    });
    addEventListener('beforeprint', eager);                  // Ctrl+P: 아직 받지 않은 그림을 바로 받기 시작(할 수 있는 만큼)
    rail();
    // 같은 페이지 안 링크(#절): 바로 뛰지 않고 부드럽게 스크롤. 주소의 #도 바꾸되 hashchange는 일으키지 않음(go()의 즉시 이동이 덮어쓰지 않게)
    root.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      const id = decodeURIComponent(a.getAttribute('href').slice(1));
      const el = id ? document.getElementById(id) : null;
      if (!el && id !== 'top') return;
      e.preventDefault();
      const y = el && id !== 'cover' ? el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) : 0;
      glide(y);
      try { history.pushState(null, '', id === 'top' ? `${location.pathname}${location.search}` : `#${encodeURIComponent(id)}`); } catch { /* 그대로 */ }
    });
  }

  // 스르륵 스크롤: 직접 그림(브라우저의 smooth는 Windows '애니메이션 효과'를 끄면 바로 뛰어 버림 — 사용자가 움직임을 원함)
  let glideId = 0;
  function glide(to) {
    const from = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    to = Math.max(0, Math.min(max, Math.round(to)));
    const d = to - from, ms = Math.min(900, 380 + Math.abs(d) * 0.18), t0 = performance.now(), id = ++glideId;
    if (!d) return;
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const stop = () => { glideId++; };
    addEventListener('wheel', stop, { once: true, passive: true });       // 사용자가 휠을 굴리면 멈춤
    addEventListener('touchstart', stop, { once: true, passive: true });
    const step = (now) => {
      if (id !== glideId) return;
      const x = Math.min(1, (now - t0) / ms);
      scrollTo({ top: from + d * ease(x), behavior: 'instant' });
      if (x < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { if (id === glideId) { glideId++; scrollTo({ top: to, behavior: 'instant' }); } }, ms + 120);   // 그림이 멈춘 창(가려진 탭)에서도 끝 위치는 맞춤
  }

  // 오른쪽 바로 가기 칸(상세 문서의 오른쪽 칸과 같은 모양): 이 페이지의 절 목록 + 지금 보는 절 표시 + 맨 위로.
  //   화면이 넓을 때만(본문 옆에 자리가 날 때, CSS가 정함). 인쇄·좁은 화면에서는 숨김
  function rail() {
    const view = document.body.dataset.view || 'main';
    let items;
    if (view === 'projects') {
      const secs = [...root.querySelectorAll('main > section.proj')];
      items = secs.length === 1
        ? [[secs[0].id, '프로젝트 소개'], ...[...secs[0].querySelectorAll('.pcore[id]')].map((c) => [c.id, c.querySelector('.pc-h')?.textContent.trim() || '주요 기능'])]
        : secs.map((x) => [x.id, x.querySelector('h2')?.textContent.trim() || x.id]);
    } else {
      items = [...root.querySelectorAll('main > section[id]:not(#cover), main > footer[id]')]
        .map((x) => [x.id, x.querySelector('.sec-head h2')?.textContent.trim() || (x.id === 'contact' ? '연락처' : x.id)]);
    }
    if (items.length < 2) return;
    const box = document.createElement('aside');
    box.className = 'pf-rail no-print';
    box.setAttribute('aria-label', '바로 가기');
    box.innerHTML = `<div class="rail-card"><p class="rail-title">바로 가기</p><ol class="rail-list">${items.map(([id, label]) => `<li><a href="#${esc(id)}">${esc(label)}</a></li>`).join('')}</ol></div>
      <div class="rail-card rail-misc"><a href="#top">맨 위로 ↑</a></div>`;
    root.appendChild(box);
    const links = [...box.querySelectorAll('.rail-list a')], els = items.map(([id]) => document.getElementById(id));
    const mark = () => {
      const line = innerHeight * 0.35;
      let k = -1;
      els.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= line) k = i; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) k = els.length - 1;   // 맨 아래: 마지막 절
      links.forEach((a, i) => (i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    };
    addEventListener('scroll', mark, { passive: true });
    addEventListener('resize', mark);
    mark();
  }

  const eager = () => document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
  const loaded = (i) => (i.complete ? null : new Promise((r) => {     // decode()·rAF는 쓰지 않음: 가려진 창에서 끝나지 않음(슬라이드 키트와 같은 이유)
    i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }));
  async function loadAll(ms) {
    eager();
    await Promise.race([Promise.all([...document.images].map(loaded)), new Promise((r) => setTimeout(r, ms))]);
  }

  // 준비: 데스크톱 기기면 그림을 미리 다 받아 Ctrl+P도 빠짐없이 인쇄(휴대폰·데이터 절약 모드는 화면에 올 때 받음)
  async function settle() {
    const desk = matchMedia('(pointer: fine)').matches && !(navigator.connection && navigator.connection.saveData);
    if (desk) eager();
    await Promise.race([Promise.all([...document.querySelectorAll('img:not([loading="lazy"])')].map(loaded)), new Promise((r) => setTimeout(r, 20000))]);
    if (document.fonts) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]);
    if (!userMoved) {                                                  // 글꼴이 바뀌며 절 높이가 달라져 도착 위치가 밀린 만큼 다시 맞춤
      const el = arrived && document.getElementById(arrived);
      if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
      else if (restoreY) scrollTo({ top: restoreY, behavior: 'instant' });
    }
    html.dataset.pfReady = 'yes';
    resolveReady(report());
    if (new URLSearchParams(location.search).get('pf-audit') === '1') writeAudit();
  }

  function report() {
    const imgs = [...document.images];
    return {
      page: 'portfolio', ready: html.dataset.pfReady, sections: info.sections, projects: info.projects,
      images: { total: imgs.length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.getAttribute('src')),
                pending: imgs.filter((i) => !i.complete).map((i) => i.getAttribute('src')) },
      deckLinks: [...document.querySelectorAll('.flist a.pill')].map((a) => a.getAttribute('href')),
      overflowX: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      errors: info.errors, strings: PF.stringsReport(),
    };
  }
  function writeAudit() {
    let pre = document.getElementById('pf-audit');
    if (!pre) { pre = document.createElement('pre'); pre.id = 'pf-audit'; pre.hidden = true; document.body.appendChild(pre); }
    const bytes = new TextEncoder().encode(JSON.stringify(report()));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    pre.textContent = btoa(bin);
  }
})();
