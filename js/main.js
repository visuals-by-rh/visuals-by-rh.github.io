(function () {
  'use strict';

  /* ---------- category carousel ---------- */
  var cards = Array.prototype.slice.call(document.querySelectorAll('.fan-card'));
  var nameEl = document.getElementById('active-name');
  var descEl = document.getElementById('active-desc');
  var n = cards.length;
  var active = 0;

  function render() {
    cards.forEach(function (card, i) {
      var on = i === active;
      card.classList.toggle('is-active', on);
      if (on) {
        nameEl.textContent = card.querySelector('.card-name').textContent;
        descEl.textContent = card.querySelector('.card-desc').textContent;
      }
    });
  }

  function go(i) {
    active = (i + n) % n;
    render();
  }

  // The carousel only exists on the homepage.
  var stage = document.querySelector('.fan-stage');
  if (stage) {

    /* drag / swipe: left highlights the next card, right the previous one */
    var drag = null;
    var suppressClick = false;
    var dragEndedAt = 0;

    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, dx: 0, moving: false };
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dx = e.clientX - drag.x;
      if (!drag.moving && Math.abs(drag.dx) > 8) {
        drag.moving = true;
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('is-dragging');
      }
      if (drag.moving) stage.style.transform = 'translateX(' + drag.dx * 0.25 + 'px)';
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moving) {
        var dist = Math.abs(drag.dx);
        var steps = dist > stage.offsetWidth * 0.6 ? 2 : (dist >= 50 ? 1 : 0);
        if (steps) go(active + (drag.dx < 0 ? steps : -steps));
        stage.style.transform = '';
        stage.classList.remove('is-dragging');
        // the click that follows a drag must not pick a card
        suppressClick = true;
        dragEndedAt = Date.now();
        setTimeout(function () { suppressClick = false; }, 0);
      }
      drag = null;
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('click', function (e) {
      if (suppressClick) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    /* hovering with a mouse or tabbing to a card highlights it */
    cards.forEach(function (card, i) {
      card.addEventListener('pointerenter', function (e) {
        // ignore the enter event the browser fires when a drag is released over a card
        if (e.pointerType === 'mouse' && !drag && Date.now() - dragEndedAt > 400) go(i);
      });
      // keyboard focus only: a mouse press also focuses, and must not move the highlight mid-drag
      card.addEventListener('focus', function () { if (card.matches(':focus-visible')) go(i); });
    });
  }

  /* ---------- video stills: hide a card's still once its Vimeo video plays ---------- */
  var stills = document.querySelectorAll('.card-video');
  if (stills.length) {
    var listen = function (frame) {
      ['timeupdate', 'playProgress'].forEach(function (ev) {
        frame.contentWindow.postMessage(JSON.stringify({ method: 'addEventListener', value: ev }), 'https://player.vimeo.com');
      });
    };
    Array.prototype.forEach.call(stills, function (box) {
      var frame = box.querySelector('iframe');
      if (frame) frame.addEventListener('load', function () { listen(frame); });
    });
    window.addEventListener('message', function (e) {
      if (e.origin !== 'https://player.vimeo.com') return;
      var data = e.data;
      if (typeof data === 'string') { try { data = JSON.parse(data); } catch (err) { return; } }
      Array.prototype.forEach.call(stills, function (box) {
        var frame = box.querySelector('iframe');
        if (!frame || frame.contentWindow !== e.source) return;
        if (data.event === 'ready') listen(frame);
        else if (data.event === 'timeupdate' || data.event === 'playProgress') {
          box.classList.add('is-playing');
        }
      });
    });
  }

  /* ---------- lightbox (Graphic page): click an image to enlarge it, click again to put it back ---------- */
  var zoomImgs = document.querySelectorAll('.gallery-zoom .shot > img');
  if (zoomImgs.length) {
    var box = null;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var place = function (el, r) {
      el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
      el.style.width = r.width + 'px'; el.style.height = r.height + 'px';
    };
    // the image at 80% of the screen, centred, keeping its shape
    var bigRect = function (img) {
      var vw = window.innerWidth, vh = window.innerHeight;
      var ratio = img.naturalWidth / img.naturalHeight || img.width / img.height;
      var w = Math.min(vw * 0.8, vh * 0.8 * ratio), h = w / ratio;
      return { left: (vw - w) / 2, top: (vh - h) / 2, width: w, height: h };
    };
    var openBox = function (img) {
      if (box) return;
      var wrap = document.createElement('div');
      wrap.className = 'lightbox';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', img.alt);
      wrap.tabIndex = -1;
      var big = document.createElement('img');
      big.className = 'lightbox-img';
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      wrap.appendChild(big);
      document.body.appendChild(wrap);
      place(big, img.getBoundingClientRect());
      img.style.visibility = 'hidden';
      box = { wrap: wrap, big: big, img: img };
      big.getBoundingClientRect(); // start the animation from the image's place in the gallery
      wrap.classList.add('is-open');
      place(big, bigRect(img));
      wrap.addEventListener('click', closeBox);
      // the page stays where it is while an image is open
      wrap.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
      wrap.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
      wrap.focus({ preventScroll: true });
    };
    var closeBox = function () {
      if (!box || box.closing) return;
      var b = box;
      b.closing = true;
      b.wrap.classList.remove('is-open');
      place(b.big, b.img.getBoundingClientRect());
      var done = function () {
        if (!b.wrap.parentNode) return;
        b.wrap.parentNode.removeChild(b.wrap);
        b.img.style.visibility = '';
        b.img.focus({ preventScroll: true });
        box = null;
      };
      if (reduceMotion.matches) done();
      else { b.big.addEventListener('transitionend', done); setTimeout(done, 800); }
    };
    Array.prototype.forEach.call(zoomImgs, function (img) {
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      img.addEventListener('click', function () { openBox(img); });
      img.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openBox(img); }
      });
    });
    document.addEventListener('keydown', function (e) {
      if (box && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); closeBox(); }
    });
    window.addEventListener('resize', function () { if (box && !box.closing) place(box.big, bigRect(box.img)); });
  }

  /* ---------- photo filters (Photo page) ---------- */
  var gallery = document.querySelector('.gallery');
  if (gallery) {
    var shots = gallery.querySelectorAll('.shot');
    var pills = document.querySelectorAll('.filter');
    var emptyEl = document.querySelector('.gallery-empty');
    var tagNames = Array.prototype.map.call(pills, function (b) { return b.dataset.filter; });

    var applyFilter = function (tag) {
      var shown = 0;
      Array.prototype.forEach.call(shots, function (shot) {
        var tags = (shot.dataset.tags || '').split(/\s+/);
        var show = tag === 'all' || tags.indexOf(tag) !== -1;
        shot.hidden = !show;
        if (show) shown++;
      });
      Array.prototype.forEach.call(pills, function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.filter === tag));
      });
      emptyEl.hidden = shown > 0;
    };

    var tagFromHash = function () {
      var h = decodeURIComponent(location.hash.slice(1));
      return tagNames.indexOf(h) !== -1 ? h : 'all';
    };

    Array.prototype.forEach.call(pills, function (b) {
      b.addEventListener('click', function () {
        var tag = b.dataset.filter;
        history.replaceState(null, '', tag === 'all' ? location.pathname : '#' + tag);
        applyFilter(tag);
      });
    });
    window.addEventListener('hashchange', function () { applyFilter(tagFromHash()); });
    applyFilter(tagFromHash());
  }

  /* ---------- EN/DE language toggle ---------- */
  var de = {
    navLabel: 'Hauptnavigation', langLabel: 'Sprache',
    graphic: 'Grafik', digital: 'Digital', photo: 'Foto', video: 'Video', about: 'Über mich',
    dGraphic: 'Identität, Print, Editorial', dDigital: 'Web, UI, Interaktion', dPhoto: 'Porträt, Produkt, Orte',
    dVideo: 'Motion, Kurzfilm, Schnitt',
    thumb: '[Vorschaubild]',
    selectedWork: 'Highlights',
    projectImage: '[Projektbild]', videoStill: '[Videostill]',
    aboutMe: 'Über mich',
    aboutHeading: 'Sei kreativ, liebe deine Arbeit, überrasche dich selbst und das Publikum.',
    aboutText: 'Ich liebe es, visuelle Erlebnisse zu kreieren, die begeistern und Marken eine unverwechselbare Identität verleihen. Ob Fotografie, Grafikdesign, Video oder digitale Lösungen – meine Passion ist es, Ideen in starke Visuals zu verwandeln. Denn grossartige Brands verdienen einen starken visuellen Auftritt, um sichtbar, authentisch und glaubwürdig zu werden.',
    filterLabel: 'Nach Kategorie filtern', all: 'Alle', portraits: 'Porträts', branding: 'Branding',
    events: 'Events', wedding: 'Hochzeit', sport: 'Sport', fashion: 'Fashion', noItems: 'Noch keine Projekte in dieser Kategorie.',
    print: 'Print',
    websites: 'Websites', socialMedia: 'Social Media', animations: 'Animationen', games: 'Games',
    more: 'Mehr', backToPhoto: 'Zurück zu Foto', labelYear: 'Jahr', labelLocation: 'Ort',
    locZurich: 'Zürich',
    titleOpeningDay: 'Eröffnungstag', titleBooks: 'Bücher', titleArtExhibition: 'Kunstausstellung', titleKitchenBattle: 'Kochduell', titleCivilWedding: 'Zivilhochzeit', titleBeautyMeetsNature: 'Schönheit trifft Natur', titleScarfs: 'Schals', titleLino: 'Professionelle Porträts in Zürich', titlePatumbah: 'Romantische Fotos im Park',
    vidKarate: 'Kyokushinkai Karate Zürich', vidNeurografik: 'Neurografik mit Martina Schöne', vidRedSox: 'Red Sox Hockey Club', vidOrient: 'Highlights vom Orient', vidAnca: 'Gemälde von Anca',
    introScarfs: 'Ich durfte diese wunderschönen Schals für Jonas Van den Bulcke fotografieren.',
    introArtExhibition: 'Wenn es um grosse Leinwände geht, ist Rekha definitiv nicht schüchtern! Und genauso furchtlos experimentiert sie mit neuen Techniken – sie probiert immer wieder Neues aus, fügt manchmal getrocknete Blumen für einen schönen 3D-Effekt hinzu oder spielt sogar mit echtem Haar und anderen unerwarteten Materialien.',
    introBooks: 'Kinder- und Erwachsenenbücher von PurPua, inspiriert von wahren Geschichten über Katzen.',
    introOpeningDay: 'Reiki ist eine wunderschöne Praxis rund um die Lebensenergie. Ein paar Eindrücke vom Eröffnungsapéro von PurPua in Zürich.',
    introKitchenBattle: 'Ein einzigartiges kulinarisches Event, bei dem zwei Restaurantteams für über 150 Gäste ein grossartiges Drei-Gänge-Menü kreieren. Die Zutaten sind vorgegeben, doch der Kreativität sind keine Grenzen gesetzt. Es war wirklich beeindruckend zu sehen, was die talentierten Teams vom Restaurant Satt und vom Montmarte gezaubert haben.',
    introMassage1: 'Wenn du dir eine wohlverdiente Auszeit gönnen möchtest, ist eine Massage vielleicht genau das Richtige.',
    introMassage2: 'Ich durfte Kerri in ihrem schönen Zuhause besuchen und ihre Arbeit als Masseurin festhalten – von intimen Nahaufnahmen bis zu natürlichen Porträts.',
    introMassage3: 'Bilder, die die Ruhe, Wärme und achtsame Berührung hinter ihren Massagen widerspiegeln.',
    introMassage4: 'Hier kannst du bei Kerri eine Massage buchen (Zürich, Affoltern):',
    introAma: 'Manchmal liegen die besten Locations für ein Fashion-Shooting gleich um die Ecke.',
    introInala: 'Von null auf über 10\'000 Follower. Ich durfte einige der allerersten Fashion-Fotos für Inala machen und die unglaubliche Entwicklung der Marke von Anfang an miterleben.',
    locKriens: 'Kriens, Schweiz',
    introCivilWedding: 'Momente festhalten, die ein Leben lang bleiben.',
    introLiquidsAtelier: 'Grossartige Marken verdienen grossartige Fotos. Wir hatten viel Spass, diese Bilder an einem warmen Sommerabend zu gestalten und mit dem wechselnden Tageslicht zu spielen, während die Sonne langsam unterging. So konnten wir mit verschiedenen Stimmungen und Stilen experimentieren – entstanden ist eine vielseitige Bildsammlung, die dieser Marke einen grossartigen Start ermöglicht.',
    introLino: 'Es war eine Freude, Lino für seine neuen Business-Porträts zu fotografieren, mit denen er seine Website als Stadtführer auffrischt.',
    introPatumbah1: 'Warum gönnst du dir nicht ein romantisches Fotoshooting und schaffst wunderschöne Erinnerungen, die du für immer bewahren kannst?',
    introPatumbah2: 'Zürich hat so viele wunderschöne Parks, die die perfekte Kulisse für ein Fotoshooting bieten. Wir hatten besonderes Glück, noch so viele Magnolienblüten zu finden – sie verleihen diesen schönen Fotos einen zusätzlichen Hauch von Magie.',
    introFashionOclock: 'Eine perfekte Verbindung aus Stil, Eleganz und starkem Ausdruck. Detailreich, einzigartig und inspirierend.',
    introGirlsFun: 'Wenn du ein schlichtes Outfit trägst und ihm das gewisse Etwas verleihen möchtest, ist das wahrscheinlich genau das Richtige für dich.',
    introWakeboard: 'Was für ein Gefühl … Selbst als Zuschauerin spürte ich die Aufregung und Konzentration vor jedem Sprung.',
    titlePosing: 'Posieren wie ein Model', introPosing: 'Es war schön, Ronja im Studio zu haben. Ihre Professionalität ist wirklich inspirierend.',
    titleChocolate: 'Einfach Schokolade', introChocolate: 'Von weiss bis schwarz – ganz nach deinem Geschmack.',
    introBeautyMeetsNature: 'Manchmal braucht es nur ein Model, eine schöne Location und die Blitzausrüstung. Ich liebe es, mit dem Zusammenspiel von Menschen und Objekten zu experimentieren, unerwartete Kombinationen auszuprobieren und etwas Einzigartiges zu schaffen.'
  };

  // English comes from the HTML itself, captured before any swap.
  var en = {};
  var textEls = document.querySelectorAll('[data-i18n]');
  var ariaEls = document.querySelectorAll('[data-i18n-aria]');
  Array.prototype.forEach.call(textEls, function (el) { en[el.dataset.i18n] = el.textContent; });
  Array.prototype.forEach.call(ariaEls, function (el) { en[el.dataset.i18nAria] = el.getAttribute('aria-label'); });

  var langButtons = document.querySelectorAll('.lang button');

  function setLang(lang, remember) {
    var dict = lang === 'de' ? de : en;
    document.documentElement.lang = lang;
    Array.prototype.forEach.call(textEls, function (el) { el.textContent = dict[el.dataset.i18n]; });
    Array.prototype.forEach.call(ariaEls, function (el) { el.setAttribute('aria-label', dict[el.dataset.i18nAria]); });
    Array.prototype.forEach.call(langButtons, function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    });
    render();
    if (remember) {
      try { localStorage.setItem('lang', lang); } catch (e) { /* storage blocked */ }
    }
  }

  Array.prototype.forEach.call(langButtons, function (b) {
    b.addEventListener('click', function () { setLang(b.dataset.lang, true); });
  });

  var saved = null;
  try { saved = localStorage.getItem('lang'); } catch (e) { /* storage blocked */ }
  var browserDe = (navigator.language || '').toLowerCase().indexOf('de') === 0;
  setLang(saved === 'de' || saved === 'en' ? saved : (browserDe ? 'de' : 'en'));
})();
