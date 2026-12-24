/* Mayo Japan: menu, quote list, catalogue filter, 3D lamp controls,
   grain viewer, tile calculator, office clocks, inquiry form. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Menu */
  const nav = $('#nav'), menu = $('.menu'), drop = $('.site details');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
    menu.textContent = open ? 'Close' : 'Menu';
    document.body.style.overflow = open ? 'hidden' : '';
  };
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  matchMedia('(min-width: 1021px)').addEventListener('change', () => { setMenu(false); drop.open = false; });
  document.addEventListener('click', e => { if (!drop.contains(e.target)) drop.open = false; });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (drop.open) { drop.open = false; $('summary', drop).focus(); }
    else if (nav.classList.contains('open')) { setMenu(false); menu.focus(); }
  });

  /* Quote list: [{name, qty}], kept in this browser */
  const KEY = 'mayo-quote';
  let list = [];
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved)) list = saved.filter(i => i && typeof i.name === 'string');
  } catch { /* storage unavailable or damaged: start empty */ }
  const has = name => list.some(i => i.name === name);
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* still works for this page */ }
    paint();
  };
  const paint = () => {
    const c = $('.count');
    c.hidden = !list.length;
    c.textContent = list.length;
    c.setAttribute('aria-label', `${list.length} on your quote list`);
    $$('.add').forEach(b => {
      const on = has(b.dataset.name);
      b.setAttribute('aria-pressed', on);
      b.textContent = on ? 'On your list' : 'Add to quote';
    });
  };
  $$('.add').forEach(b => b.addEventListener('click', () => {
    const name = b.dataset.name;
    if (has(name)) list = list.filter(i => i.name !== name);
    else list.push({ name, qty: '' });
    save();
  }));

  /* Catalogue filter */
  $$('[data-filter]').forEach(group => {
    const items = $$('.goods li'), tally = $('.tally');
    group.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      $$('button', group).forEach(x => x.setAttribute('aria-pressed', x === b));
      items.forEach(li => { li.hidden = b.value !== 'all' && !li.dataset.cat.split(' ').includes(b.value); });
      tally.textContent = `${items.filter(li => !li.hidden).length} products`;
    });
  });

  /* 3D scripts, each fetched once and only when a scene needs it */
  const loads = {};
  const load = src => loads[src] ||= new Promise((done, fail) => {
    const el = document.createElement('script');
    el.src = src; el.onload = done; el.onerror = fail; document.head.append(el);
  });

  /* 3D hero: the photograph shows first and stays if 3D is not possible */
  const hero = $('.hero');
  if (hero) {
    const stage = $('.stage', hero), forms = $('.forms', hero), about = $('.about', forms);
    const words = {
      rock: ['Raw rock, as it leaves the Warcha mine.', 'our-factory.html', 'See the factory'],
      chunks: ['Chunks, 20 to 100 mm.', 'edible-salt.html', 'See edible salt'],
      grains: ['Grains, from 25 mesh powder to 7 mm.', 'edible-salt.html', 'See all grades'],
      tiles: ['Tiles, 8 × 4 × 2 in, for walls and saunas.', 'crafted-lamps.html#tiles', 'Plan a salt wall']
    };
    (async () => {
      try {
        if (document.readyState !== 'complete') await new Promise(done => addEventListener('load', done, { once: true }));
        await load('js/vendor/three.min.js');
        await load('js/salt3d.js');
        await load('js/hero3d.js');
        const show = name => {
          const [text, href, link] = words[name], a = document.createElement('a');
          a.href = href; a.textContent = link;
          about.replaceChildren(`${text} `, a);
          $$('.pick button', forms).forEach(b => b.setAttribute('aria-pressed', b.value === name));
          model.form(name);
        };
        const model = window.MayoHero(stage, { calm, onTap: show });
        $('.pick', forms).addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.value); });
        let near = true;
        const go = () => model.run(near && !document.hidden);
        new IntersectionObserver(seen => { near = seen.at(-1).isIntersecting; go(); }).observe(hero);
        document.addEventListener('visibilitychange', go);
        forms.hidden = false; hero.classList.add('ready'); go();
      } catch (err) { console.warn('3D hero unavailable:', err); }
    })();
  }

  /* Showroom: shelves light up on arrival, and the pointer carries a light */
  $$('.shelf').forEach(shelf => {
    const arrive = new IntersectionObserver(seen => {
      if (seen.some(e => e.isIntersecting)) { shelf.classList.add('on'); arrive.disconnect(); }
    }, { threshold: .35 });
    arrive.observe(shelf);
    shelf.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const box = shelf.getBoundingClientRect();
      shelf.style.setProperty('--x', `${e.clientX - box.left}px`);
      shelf.style.setProperty('--y', `${e.clientY - box.top}px`);
    });
    shelf.addEventListener('pointerleave', () => shelf.style.setProperty('--x', '-999px'));
  });

  /* 3D lamp: loaded only when the visitor gets near it */
  const lamp = $('.lamp');
  if (lamp) {
    const stage = $('.stage', lamp), sw = $('.switch', lamp), dim = $('#lamp-dim'), kg = $('#lamp-kg'), size = $('#lamp-size'), said = $('.said', lamp);
    let model = null, near = false;
    const light = on => {
      sw.setAttribute('aria-checked', on);
      lamp.classList.toggle('off', !on);
      model?.set('on', on);
    };
    const toggle = () => light(sw.getAttribute('aria-checked') !== 'true');
    const weigh = () => {
      size.textContent = `${kg.value} kg${model ? `, about ${Math.round(model.height(+kg.value))} cm tall` : ''}`;
      model?.set('kg', +kg.value);
    };
    const sync = () => {
      light(sw.getAttribute('aria-checked') === 'true');
      model.set('dim', dim.value / 100); weigh();
      $$('[data-lamp]', lamp).forEach(g => model.set(g.dataset.lamp, +$('[aria-pressed=true]', g).value));
    };
    sw.addEventListener('click', toggle);
    dim.addEventListener('input', () => { model?.set('dim', dim.value / 100); if (sw.getAttribute('aria-checked') !== 'true') light(true); });
    kg.addEventListener('input', weigh);
    $$('[data-lamp]', lamp).forEach(g => g.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      $$('button', g).forEach(x => x.setAttribute('aria-pressed', x === b));
      model?.set(g.dataset.lamp, +b.value);
    }));
    $('#lamp-add').addEventListener('click', () => {
      const pick = k => $(`[data-lamp=${k}] [aria-pressed=true]`, lamp).textContent.toLowerCase();
      const name = `Natural lamp, ${kg.value} kg, ${pick('pale')}, ${pick('onyx')}`;
      if (!has(name)) { list.push({ name, qty: '' }); save(); }
      const a = document.createElement('a');
      a.href = 'inquiry.html'; a.textContent = 'Go to your quote list';
      said.replaceChildren('Added. ', a);
    });
    const start = async () => {
      try {
        await load('js/vendor/three.min.js');
        await load('js/salt3d.js');
        await load('js/lamp3d.js');
        model = window.MayoLamp(stage, { calm, kg: +kg.value, onToggle: toggle });
        sync(); lamp.classList.add('ready'); model.run(near && !document.hidden);
      } catch (err) {
        /* no WebGL, or a blocked script: show the photograph */
        console.warn('3D lamp unavailable:', err);
        $('img', stage).hidden = false; lamp.classList.add('flat');
      }
    };
    const soon = new IntersectionObserver(seen => {
      if (seen.some(e => e.isIntersecting)) { soon.disconnect(); start(); }
    }, { rootMargin: '700px' });
    soon.observe(stage);
    new IntersectionObserver(seen => { near = seen.at(-1).isIntersecting; model?.run(near && !document.hidden); }).observe(stage);
    document.addEventListener('visibilitychange', () => model?.run(near && !document.hidden));
  }

  /* Grain viewer: photographed rocks (a 5 x 2 sheet per colour), scaled so
     every grade is shown at the same millimetre scale */
  const grain = $('.grain');
  if (grain) {
    const cv = $('canvas', grain), ctx = cv.getContext('2d');
    const kinds = {
      mesh: { min: .4, max: .7, name: '25 mesh powder', about: 'Under 0.7 mm. Shakers and seasoning blends.', hue: 'dark' },
      fine: { min: 1, max: 2, name: 'Fine granules', about: '1 to 2 mm. Table salt and cooking.', hue: 'light' },
      coarse: { min: 3, max: 5, name: 'Coarse granules', about: '3 to 5 mm. Grinders, cooking and bath salt.', hue: 'dark' },
      extra: { min: 5, max: 7, name: 'Extra coarse', about: '5 to 7 mm. Spa, bath and decorative jars.', hue: 'light' },
      chunk: { name: 'Raw chunks', about: '20 to 100 mm. Display, grating and salt blocks.', hue: 'dark' }
    };
    const CELL = 300, sheets = {};
    let kind = 'coarse', near = false;
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    /* rocks shrunk in halves, so small grains stay crisp */
    const rocks = (sheet, size) => Array.from({ length: 10 }, (_, i) => {
      let c = canvas(CELL, CELL), s = CELL;
      c.getContext('2d').drawImage(sheet, i % 5 * CELL, Math.floor(i / 5) * CELL, CELL, CELL, 0, 0, CELL, CELL);
      while (s / 2 >= Math.max(size, 4)) {
        const half = canvas(s / 2, s / 2);
        half.getContext('2d').drawImage(c, 0, 0, s / 2, s / 2);
        c = half; s = Math.floor(s / 2);
      }
      return c;
    });
    const soft = canvas(64, 64);
    {
      const g = soft.getContext('2d'), r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
      r.addColorStop(0, 'rgb(38 8 4 / .8)'); r.addColorStop(1, 'rgb(38 8 4 / 0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    }
    const draw = () => {
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w || !near) return;
      const k = kinds[kind], sheet = sheets[k.hue];
      if (!sheet) {
        const im = new Image();
        im.onload = () => { sheets[k.hue] = im; draw(); };
        im.src = `assets/img/grains-${k.hue}.webp`;
        return;
      }
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingQuality = 'high';
      const small = w < 600, mm = w / (small ? 40 : 90), floor = h - 46, chunk = kind === 'chunk';
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const set = rocks(sheet, (chunk ? 30 : k.max) * mm * dpr);
      const put = (x, y, d, i, turn, shade) => {
        if (shade) ctx.drawImage(soft, x - d * .68, y - d * .5, d * 1.36, d * 1.36);
        ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
        ctx.scale(rnd() < .5 ? -1 : 1, 1);
        ctx.drawImage(set[i], -d / 2, -d / 2, d, d);
        ctx.restore();
      };
      if (chunk) {
        /* too big to heap: [x mm, size mm, rock, height as a share of size] */
        (small ? [[11, 21, 7, .66], [30, 19, 6, 1]] : [[13, 25, 7, .66], [36, 22, 3, .97], [58, 23, 8, 1], [79, 20, 6, 1]])
          .forEach(([x, mmSize, i, tall]) => {
            const d = mmSize * mm;
            ctx.drawImage(soft, x * mm - d * .62, floor - d * .1, d * 1.24, d * .2);
            put(x * mm, floor - d * tall / 2 + d * .015, d, i, 0, false);
          });
      } else {
        const mean = (k.min + k.max) / 2 * mm, step = mean * .6;
        const heap = x => floor + mean * .4 - h * .7 * Math.exp(-(((x - w * .5) / (w * .29)) ** 2));
        /* salt behind the front grains, so gaps read as depth */
        ctx.beginPath(); ctx.moveTo(0, floor);
        for (let x = 0; x <= w; x += 6) ctx.lineTo(x, Math.min(floor, heap(x) + mean * .7));
        ctx.lineTo(w, floor); ctx.fillStyle = k.hue === 'dark' ? '#6e2a1c' : '#a8705f'; ctx.fill();
        for (let y = floor - h; y < floor + step; y += step)
          for (let x = -step; x < w + step; x += step) {
            const px = x + (rnd() - .5) * step * 1.3, py = y + (rnd() - .5) * step * 1.1;
            const d = (k.min + rnd() * (k.max - k.min)) * mm;
            if (py < heap(px)) continue;
            put(px, Math.min(py, floor - d * .36), d * 1.08, Math.floor(rnd() * 10), (rnd() - .5) * (d < 24 ? 6.28 : 1.5), true);
          }
        /* light falls from the upper left */
        ctx.globalCompositeOperation = 'source-atop';
        const side = ctx.createLinearGradient(w * .3, 0, w * .85, floor);
        side.addColorStop(0, 'rgb(255 214 190 / .1)'); side.addColorStop(.45, 'rgb(40 8 4 / 0)'); side.addColorStop(1, 'rgb(40 8 4 / .55)');
        ctx.fillStyle = side; ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.fillStyle = '#2a1a16'; ctx.fillRect(0, floor, w, h - floor);
      ctx.fillStyle = '#fff3ec'; ctx.font = '500 14px "Zen Kaku Gothic New", sans-serif'; ctx.textAlign = 'center';
      for (let i = 0; i * mm * 5 < w; i++) {
        const x = i * mm * 5, whole = i % 2 === 0;
        ctx.fillRect(x, floor, 1.5, whole ? 14 : 8);
        if (whole && i && x < w - 24) ctx.fillText(`${i / 2} cm`, x, floor + 32);
      }
    };
    const show = () => {
      const k = kinds[kind];
      $('.read b', grain).textContent = k.name;
      $('.read span', grain).textContent = k.about;
      cv.setAttribute('aria-label', `${k.name} shown to scale beside a centimetre ruler. ${k.about}`);
      draw();
    };
    $('.pick', grain).addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      kind = b.value;
      $$('.pick button', grain).forEach(x => x.setAttribute('aria-pressed', x === b));
      show();
    });
    new ResizeObserver(draw).observe(cv);
    const wake = new IntersectionObserver(seen => {
      if (seen.some(e => e.isIntersecting)) { near = true; wake.disconnect(); draw(); }
    }, { rootMargin: '600px' });
    wake.observe(cv);
    show();
  }

  /* Tile calculator: 8 x 4 in face, 2 in deep, halite about 2.16 g/cm3 */
  const calc = $('#tile-calc');
  if (calc) {
    const run = () => {
      const w = parseFloat(calc.wide.value), h = parseFloat(calc.high.value), ok = w > 0 && h > 0;
      const n = ok ? Math.ceil(w * h * 1.1 / (.2032 * .1016)) : 0;
      $('output', calc).textContent = ok ? `${n.toLocaleString('en')} tiles` : 'Enter a size';
      $('.weight', calc).textContent = ok ? `About ${Math.round(n * 2.27).toLocaleString('en')} kg of salt, with 10% spare for cuts.` : 'Width and height in metres.';
      $('button', calc).disabled = !ok;
      return n;
    };
    calc.addEventListener('input', run);
    calc.addEventListener('submit', e => {
      e.preventDefault();
      const n = run();
      if (!n) return;
      /* same name as the catalogue entry, so tiles are listed only once */
      const name = $('#carft09 .add').dataset.name;
      list = list.filter(i => i.name !== name);
      list.push({ name, qty: `${n} tiles` });
      save();
      $('.done', calc).hidden = false;
    });
    run();
  }

  /* Office clocks */
  const clocks = $$('[data-zone]');
  if (clocks.length) {
    const tick = () => clocks.forEach(c => {
      c.textContent = new Intl.DateTimeFormat('en-GB', { timeZone: c.dataset.zone, hour: '2-digit', minute: '2-digit' }).format(new Date());
    });
    tick(); setInterval(tick, 10000);
  }

  /* Inquiry form. The site has no server, so the inquiry is written for the
     visitor and handed to their own email app or WhatsApp to send. */
  const form = $('#inquiry');
  if (form) {
    const ul = $('.list ul'), empty = $('.list .none');
    const rows = () => {
      empty.hidden = list.length > 0;
      ul.replaceChildren(...list.map(item => {
        const li = document.createElement('li'), name = document.createElement('b');
        const qty = document.createElement('input'), del = document.createElement('button');
        name.textContent = item.name;
        qty.value = item.qty || ''; qty.placeholder = 'Quantity'; qty.setAttribute('aria-label', `Quantity of ${item.name}`);
        qty.addEventListener('input', () => { item.qty = qty.value; save(); });
        del.type = 'button'; del.textContent = '×'; del.setAttribute('aria-label', `Remove ${item.name}`);
        del.addEventListener('click', () => { list = list.filter(i => i !== item); save(); rows(); });
        li.append(name, qty, del);
        return li;
      }));
    };
    rows();
    const compose = () => {
      const v = n => form.elements[n].value.trim();
      return [
        `Name: ${v('name')}`, `Company: ${v('company')}`, `Email: ${v('email')}`, `Phone: ${v('phone')}`,
        v('country') && `Country: ${v('country')}`, v('product') && `Interested in: ${v('product')}`,
        list.length && `\nProducts:\n${list.map(i => `- ${i.name}${i.qty ? `: ${i.qty}` : ''}`).join('\n')}`,
        v('message') && `\n${v('message')}`
      ].filter(Boolean).join('\n');
    };
    const status = $('.status', form);
    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = compose(), app = e.submitter?.value === 'whatsapp';
      if (app) window.open(`https://wa.me/923004420646?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      else location.href = `mailto:info@mayojapan.com?subject=${encodeURIComponent(`Inquiry from ${form.elements.company.value.trim()}`)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
      $('p', status).textContent = `Your inquiry is written and waiting in ${app ? 'WhatsApp' : 'your email app'}. Press send there to reach us. If nothing opened, copy it and email info@mayojapan.com.`;
      status.hidden = false;
      status.scrollIntoView({ block: 'nearest' });
    });
    $('button', status).addEventListener('click', async e => {
      try { await navigator.clipboard.writeText(compose()); e.target.textContent = 'Copied'; }
      catch { e.target.textContent = 'Copying is blocked in this browser'; }
    });
  }

  paint();
})();
