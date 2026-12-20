// Fraction of the canvas's shorter side the board's diameter takes up.
const BOARD_FILL = 0.96;

const BACKGROUND_COLOR = '#2B2B2B66';
const BLACK = '#1A1A1A';
const CREAM = '#F3E9D2';
const RED = '#C8102E';
const GREEN = '#00873E';
const WIRE_COLOR = '#C0C0C0';
const NUMBER_COLOR = '#FFFFFF';

// Clockwise from the top.
const SEGMENT_NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const SEGMENT_ANGLE = (Math.PI * 2) / SEGMENT_NUMBERS.length;

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// Canvas size in CSS pixels, set by resizeCanvas.
let canvasWidth = 0;
let canvasHeight = 0;

// Radii are in millimetres, measured from the centre to the outside of each
// ring's wire, following the standard tournament board. `scale` converts them
// to pixels, so hit detection and drawing share the same numbers.
const dartboard = {
    // Centre and pixels per millimetre, set by resizeCanvas
    x: 0,
    y: 0,
    scale: 1,
    innerBull: 6.35,
    outerBull: 15.9,
    trebleInner: 99,
    trebleOuter: 107,
    doubleInner: 162,
    doubleOuter: 170,
    // Outer edge of the black number ring
    boardEdge: 225
};

function px(mm) {
    return mm * dartboard.scale;
}

// Segment i is centred on angle -90° + i * 18°. Canvas angles run clockwise
// because y points down, which matches the order of SEGMENT_NUMBERS.
function segmentStartAngle(index) {
    return -Math.PI / 2 + (index - 0.5) * SEGMENT_ANGLE;
}

// 20 and every second segment after it have black singles with red rings.
function segmentColors(index) {
    return index % 2 === 0 ? { single: BLACK, ring: RED } : { single: CREAM, ring: GREEN };
}

function drawRingSector(innerRadius, outerRadius, startAngle, endAngle, color) {
    const { x, y } = dartboard;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, px(outerRadius), startAngle, endAngle);
    ctx.arc(x, y, px(innerRadius), endAngle, startAngle, true);
    ctx.closePath();
    ctx.fill();
}

function drawBoardEdge() {
    ctx.fillStyle = BLACK;
    ctx.beginPath();
    ctx.arc(dartboard.x, dartboard.y, px(dartboard.boardEdge), 0, Math.PI * 2);
    ctx.fill();
}

function drawSegments() {
    const { outerBull, trebleInner, trebleOuter, doubleInner, doubleOuter } = dartboard;

    SEGMENT_NUMBERS.forEach((_, index) => {
        const start = segmentStartAngle(index);
        const end = start + SEGMENT_ANGLE;
        const colors = segmentColors(index);

        drawRingSector(outerBull, trebleInner, start, end, colors.single);
        drawRingSector(trebleInner, trebleOuter, start, end, colors.ring);
        drawRingSector(trebleOuter, doubleInner, start, end, colors.single);
        drawRingSector(doubleInner, doubleOuter, start, end, colors.ring);
    });
}

function drawBulls() {
    const { x, y, innerBull, outerBull } = dartboard;

    ctx.fillStyle = GREEN;
    ctx.beginPath();
    ctx.arc(x, y, px(outerBull), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(x, y, px(innerBull), 0, Math.PI * 2);
    ctx.fill();
}

// The spider: ring wires plus radial wires from the outer bull to the double ring.
function drawWires() {
    const { x, y, innerBull, outerBull, trebleInner, trebleOuter, doubleInner, doubleOuter } = dartboard;

    ctx.strokeStyle = WIRE_COLOR;
    ctx.lineWidth = 1;

    [innerBull, outerBull, trebleInner, trebleOuter, doubleInner, doubleOuter].forEach(radius => {
        ctx.beginPath();
        ctx.arc(x, y, px(radius), 0, Math.PI * 2);
        ctx.stroke();
    });

    SEGMENT_NUMBERS.forEach((_, index) => {
        const angle = segmentStartAngle(index);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle) * px(outerBull), y + Math.sin(angle) * px(outerBull));
        ctx.lineTo(x + Math.cos(angle) * px(doubleOuter), y + Math.sin(angle) * px(doubleOuter));
        ctx.stroke();
    });
}

// Numbers sit upright, centred between the double ring and the board edge.
function drawNumbers() {
    const { x, y, doubleOuter, boardEdge } = dartboard;
    const radius = px((doubleOuter + boardEdge) / 2);

    ctx.fillStyle = NUMBER_COLOR;
    ctx.font = `bold ${Math.round(px(28))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    SEGMENT_NUMBERS.forEach((number, index) => {
        const angle = -Math.PI / 2 + index * SEGMENT_ANGLE;
        ctx.fillText(number, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    });
}

function drawDartboard() {
    // Clear the last frame, or a flying dart leaves a trail outside the board
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
    drawBoardEdge();
    drawSegments();
    drawBulls();
    drawWires();
    drawNumbers();
    const now = performance.now();
    game?.darts.forEach(dart => drawDart(dart, now));
}

// Returns what a dart landing at canvas point (x, y) scores, e.g.
// { label: 'T20', score: 60 }, or a miss outside the double ring.
function scoreAt(x, y) {
    const { innerBull, outerBull, trebleInner, trebleOuter, doubleInner, doubleOuter } = dartboard;
    const dx = x - dartboard.x;
    const dy = y - dartboard.y;
    const distance = Math.hypot(dx, dy) / dartboard.scale;

    if (distance <= innerBull) return { label: 'Bull', score: 50 };
    if (distance <= outerBull) return { label: '25', score: 25 };
    if (distance > doubleOuter) return { label: 'Miss', score: 0 };

    // Angle clockwise from the top, shifted half a segment so 20 starts at 0.
    const fromTop = Math.atan2(dx, -dy) + SEGMENT_ANGLE / 2;
    const turn = Math.PI * 2;
    const index = Math.floor((((fromTop % turn) + turn) % turn) / SEGMENT_ANGLE);
    const number = SEGMENT_NUMBERS[index];

    if (distance >= trebleInner && distance <= trebleOuter) return { label: `T${number}`, score: number * 3 };
    if (distance >= doubleInner) return { label: `D${number}`, score: number * 2 };
    return { label: `${number}`, score: number };
}

// ---- Throwing darts ----

// Keeps random darts this far (mm) from a wire, so it is always clear which
// bed they landed in.
const WIRE_MARGIN = 1.5;
// Darts land in this central fraction of a bed's depth and width, so they
// sit well inside it rather than near the wires.
const LANDING_SPREAD = 0.5;
// Radius of the dart marker in mm (it never drops below 5 px)
const DART_RADIUS = 4;
const DART_COLOR = '#2E7DFF';

function randomBetween(min, max) {
    return min + Math.random() * (max - min);
}

function randomItem(items) {
    return items[Math.floor(Math.random() * items.length)];
}

// The beds a dart can be aimed at for the chosen options. The outer bull goes
// with the singles and the bull with the doubles, as in a darts checkout.
function buildTargets({ singles, doubles, triples }) {
    const targets = [];
    SEGMENT_NUMBERS.forEach((number, index) => {
        if (singles) targets.push({ kind: 'single', index, label: `${number}`, score: number });
        if (doubles) targets.push({ kind: 'double', index, label: `D${number}`, score: number * 2 });
        if (triples) targets.push({ kind: 'triple', index, label: `T${number}`, score: number * 3 });
    });
    if (singles) targets.push({ kind: 'outerBull', label: '25', score: 25 });
    if (doubles) targets.push({ kind: 'bull', label: 'Bull', score: 50 });
    return targets;
}

// A random radius around the middle of the band from `inner` to `outer`,
// at least WIRE_MARGIN from either wire.
function nearMiddle(inner, outer) {
    const middle = (inner + outer) / 2;
    const spread = Math.min((outer - inner) / 2 * LANDING_SPREAD, (outer - inner) / 2 - WIRE_MARGIN);
    return randomBetween(middle - spread, middle + spread);
}

// A random point inside the target's bed, in mm from the board centre, so
// the dart stays in place when the board is resized.
function randomPointIn(target) {
    const { innerBull, outerBull, trebleInner, trebleOuter, doubleInner, doubleOuter } = dartboard;
    let radius;
    let angle = randomBetween(0, Math.PI * 2);

    if (target.kind === 'bull') {
        radius = nearMiddle(0, innerBull);
    } else if (target.kind === 'outerBull') {
        radius = nearMiddle(innerBull, outerBull);
    } else {
        if (target.kind === 'triple') radius = nearMiddle(trebleInner, trebleOuter);
        else if (target.kind === 'double') radius = nearMiddle(doubleInner, doubleOuter);
        // Inner or outer single, equally likely
        else if (Math.random() < 0.5) radius = nearMiddle(outerBull, trebleInner);
        else radius = nearMiddle(trebleOuter, doubleInner);

        // Around the middle of the segment, and never so close to a radial
        // wire that the marker touches it
        const middle = segmentStartAngle(target.index) + SEGMENT_ANGLE / 2;
        const clearance = SEGMENT_ANGLE / 2 - (DART_RADIUS + WIRE_MARGIN) / radius;
        const spread = Math.max(0, Math.min(SEGMENT_ANGLE / 2 * LANDING_SPREAD, clearance));
        angle = randomBetween(middle - spread, middle + spread);
    }

    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

// Darts in the same turn try to land at least this far apart (mm) so their
// markers don't hide each other. Small beds like the bull can't always manage it.
const DART_SPACING = 10;

function randomPointAwayFrom(target, darts) {
    let point;
    for (let attempt = 0; attempt < 30; attempt++) {
        point = randomPointIn(target);
        if (darts.every(dart => Math.hypot(dart.point.x - point.x, dart.point.y - point.y) >= DART_SPACING)) break;
    }
    return point;
}

// Throw animation timings in ms. Each dart flies for THROW_DURATION, then
// the next is thrown after THROW_PAUSE. The impact ring shows on landing.
// With the animation turned off darts appear instantly, still THROW_PAUSE apart.
const THROW_DURATION = 680;
const THROW_PAUSE = 1550;
const IMPACT_DURATION = 250;

function easeOutCubic(t) {
    return 1 - (1 - t) ** 3;
}

// When a dart lands, and when its impact ring has faded
function landsAt(dart) {
    return dart.thrownAt + dart.flight;
}

function settlesAt(dart) {
    return landsAt(dart) + (dart.flight ? IMPACT_DURATION : 0);
}

function drawMarker(x, y, radius, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = DART_COLOR;
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
}

// A dart flies up from below the board in an arc, shrinking as it moves
// away from the player, while its shadow (if on) closes in on the landing
// spot. Darts with no flight time just appear.
function drawDart(dart, now) {
    if (now < dart.thrownAt) return;

    const x = dartboard.x + px(dart.point.x);
    const y = dartboard.y + px(dart.point.y);
    const radius = Math.max(5, px(DART_RADIUS));

    if (now < landsAt(dart)) {
        const t = (now - dart.thrownAt) / dart.flight;
        const e = easeOutCubic(t);
        const startX = dartboard.x;
        const startY = canvasHeight + radius * 3;
        const lift = Math.sin(Math.PI * t) * canvasHeight * 0.15;

        if (dart.shadow) {
            ctx.fillStyle = `rgba(0, 0, 0, ${0.35 * e})`;
            ctx.beginPath();
            ctx.arc(x, y, radius * (1 + (1 - e)), 0, Math.PI * 2);
            ctx.fill();
        }

        drawMarker(
            startX + (x - startX) * e,
            startY + (y - startY) * e - lift,
            radius * (1 + 2.5 * (1 - e)),
            Math.min(1, t * 4)
        );
        return;
    }

    drawMarker(x, y, radius, 1);

    const impact = (now - landsAt(dart)) / IMPACT_DURATION;
    if (dart.flight && impact < 1) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - impact})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, radius * (1 + 2 * impact), 0, Math.PI * 2);
        ctx.stroke();
    }
}

// ---- Number pad ----

// Three darts can score at most 180 in a visit.
const MAX_VISIT_SCORE = 180;
const MAX_PAD_DIGITS = 3;

const padDisplay = document.getElementById('pad-display');
const padKeys = document.getElementById('pad-keys');

// Greys out the keys while darts are being thrown
function setPadEnabled(enabled) {
    padKeys.classList.toggle('disabled', !enabled);
}
let padEntry = '';

function showPadEntry() {
    padDisplay.textContent = padEntry;
    padDisplay.className = padEntry === '' || entryValid(Number(padEntry)) ? '' : 'invalid';
}

// The pad takes input while a drill turn waits for an answer, and at any
// time during a 101, 301 or 501 game.
function padReady() {
    return Boolean(game?.waiting || match);
}

// A drill answer can be any total up to 180, a match visit only one that
// three darts can actually score.
function entryValid(score) {
    return match ? VISIT_SCORES.has(score) : score <= MAX_VISIT_SCORE;
}

function pressDigit(digit) {
    if (!padReady() || padEntry.length >= MAX_PAD_DIGITS) return;
    // Avoids entries like "07"
    padEntry = padEntry === '0' ? digit : padEntry + digit;
    showPadEntry();
}

function pressDelete() {
    if (!padReady()) return;
    padEntry = padEntry.slice(0, -1);
    showPadEntry();
}

function pressEnter() {
    if (!padReady() || padEntry === '' || !entryValid(Number(padEntry))) return;
    if (match) submitVisit(Number(padEntry));
    else checkAnswer(Number(padEntry));
}

// Touches act on touchstart, not click, which only fires once the finger
// lifts. Cancelling the touchstart stops the click that would follow, but
// also :active, so the `pressed` class shows the press instead. Each finger
// gets its own touchstart, so two-thumb typing works. Mice still use click.
function onPress(button, action) {
    button.addEventListener('touchstart', event => {
        event.preventDefault();
        // Cancelling the touch also stops focus moving, so finish editing
        // a player's name before the press redraws the scoreboard
        document.activeElement?.blur();
        button.classList.add('pressed');
        action();
    }, { passive: false });
    ['touchend', 'touchcancel'].forEach(type => {
        button.addEventListener(type, () => button.classList.remove('pressed'));
    });
    button.addEventListener('click', action);
}

document.querySelectorAll('#pad-keys [data-digit]').forEach(button => {
    onPress(button, () => pressDigit(button.dataset.digit));
});
onPress(document.getElementById('pad-delete'), pressDelete);
onPress(document.getElementById('pad-enter'), pressEnter);

document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || gameScreen.hidden) return;
    // The checkout dialog is open over the scoreboard
    if (routesDialog.open) return;
    // Typing a player's name
    if (event.target instanceof HTMLInputElement) return;
    if (/^[0-9]$/.test(event.key)) pressDigit(event.key);
    else if (event.key === 'Backspace') pressDelete();
    else if (event.key === 'Enter') pressEnter();
    else return;
    event.preventDefault();
});

// ---- Screens and game flow ----

// How long the result is shown before the next turn, in ms. A wrong answer
// stays longer, with extra time per dart to read the breakdown.
const RIGHT_DELAY = 600;
const WRONG_DELAY = 1200;
const WRONG_DELAY_PER_DART = 600;

const homeScreen = document.getElementById('home');
const gameScreen = document.getElementById('game');
const resultsScreen = document.getElementById('results');
const chartScreen = document.getElementById('chart');
const learnScreen = document.getElementById('learn');
const fixturesScreen = document.getElementById('fixtures');
const optionsDialog = document.getElementById('options');
const optionsForm = optionsDialog.querySelector('form');
const optionsTitle = document.getElementById('options-title');
const countLegend = document.getElementById('count-legend');
const optionsError = document.getElementById('options-error');
const progressText = document.getElementById('progress');
const tallyText = document.getElementById('tally');
const undoButton = document.getElementById('undo');
const boardArea = document.getElementById('board');
const scoreboard = document.getElementById('scoreboard');
const resultsScore = document.getElementById('results-score');
const resultsList = document.getElementById('results-misses');
const resultsWins = document.getElementById('results-wins');

// The game in progress, or null on the home and results screens.
// `waiting` is true while the player can type an answer.
let game = null;
// The 101, 301 or 501 game in progress, or null. Only one of game and match is set.
let match = null;
// Starts the last game again, for the Play again button
let replay = null;
let nextTurnTimer = 0;
let animationFrame = 0;
// Darts per turn for the mode picked on the home screen
let chosenDarts = 1;

function showScreen(screen) {
    [homeScreen, gameScreen, resultsScreen, chartScreen, learnScreen, fixturesScreen].forEach(s => { s.hidden = s !== screen; });
}

// The game screen shows the board and tally for the drill, or the
// scoreboard and undo button for 101, 301 and 501.
function showGameScreen(isMatch) {
    boardArea.hidden = isMatch;
    tallyText.hidden = isMatch;
    scoreboard.hidden = !isMatch;
    undoButton.hidden = !isMatch;
    showScreen(gameScreen);
}

// Reads the checkboxes directly rather than with FormData, which skips
// disabled ones like Shadows when the animation is off.
function readOptions() {
    const { elements } = optionsForm;
    return {
        darts: chosenDarts,
        singles: elements.singles.checked,
        doubles: elements.doubles.checked,
        triples: elements.triples.checked,
        count: Number([...elements.count].find(radio => radio.checked).value),
        animation: elements.animation.checked,
        shadows: elements.shadows.checked
    };
}

// Shadows only show during the throw animation
function updateShadowsToggle() {
    optionsForm.elements.shadows.disabled = !optionsForm.elements.animation.checked;
}
optionsForm.elements.animation.addEventListener('change', updateShadowsToggle);

// Animation is off by default for players who ask for reduced motion
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    optionsForm.elements.animation.checked = false;
    updateShadowsToggle();
}

// The options last used for each mode are kept in localStorage, under
// `darts-options-1`, `darts-options-2` and `darts-options-3`. The form's
// initial state in index.html is the default for a mode with none saved.
const defaultOptions = readOptions();

function storageKey(darts) {
    return `darts-options-${darts}`;
}

function loadSaved(key, defaults) {
    try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved && typeof saved === 'object') return { ...defaults, ...saved };
    } catch {
        // Storage blocked or the saved value is broken, use the defaults
    }
    return defaults;
}

function save(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage blocked or full, the options just won't be remembered
    }
}

function loadOptions(darts) {
    return loadSaved(storageKey(darts), defaultOptions);
}

function saveOptions({ darts, singles, doubles, triples, count, animation, shadows }) {
    save(storageKey(darts), { singles, doubles, triples, count, animation, shadows });
}

// Sets the form to `options`. A count with no matching radio button falls
// back to the default.
function showOptions(options) {
    const { elements } = optionsForm;
    elements.singles.checked = Boolean(options.singles);
    elements.doubles.checked = Boolean(options.doubles);
    elements.triples.checked = Boolean(options.triples);
    elements.animation.checked = Boolean(options.animation);
    elements.shadows.checked = Boolean(options.shadows);
    updateShadowsToggle();
    const counts = [...elements.count];
    const radio = counts.find(r => Number(r.value) === options.count)
        ?? counts.find(r => Number(r.value) === defaultOptions.count);
    radio.checked = true;
}

// With one dart a turn the count is darts, otherwise it is turns.
function turnName(darts) {
    return darts === 1 ? 'Dart' : 'Turn';
}

// Addition opens a dialog to pick 1, 2 or 3 darts a turn, which then
// opens that mode's options
const additionDialog = document.getElementById('addition');
document.getElementById('addition-button').addEventListener('click', () => {
    additionDialog.showModal();
});

document.querySelectorAll('#modes [data-darts]').forEach(button => {
    button.addEventListener('click', () => {
        additionDialog.close();
        chosenDarts = Number(button.dataset.darts);
        optionsTitle.textContent = button.textContent;
        countLegend.textContent = `${turnName(chosenDarts)}s`;
        showOptions(loadOptions(chosenDarts));
        optionsError.hidden = true;
        optionsDialog.showModal();
    });
});

optionsForm.addEventListener('submit', event => {
    if (event.submitter?.value !== 'ok') return;
    const options = readOptions();
    if (!options.singles && !options.doubles && !options.triples) {
        event.preventDefault();
        optionsError.hidden = false;
        return;
    }
    saveOptions(options);
    startGame(options);
});

function startGame(options) {
    replay = () => startGame(options);
    match = null;
    game = {
        targets: buildTargets(options),
        perTurn: options.darts,
        flight: options.animation ? THROW_DURATION : 0,
        shadows: options.shadows,
        count: options.count,
        turn: 0,
        correct: 0,
        misses: [],
        darts: [],
        waiting: false
    };
    showGameScreen(false);
    throwTurn();
}

// Throws the turn's darts one after another. The pad accepts an answer once
// the last one has landed.
function throwTurn() {
    const start = performance.now();
    game.darts = [];
    for (let i = 0; i < game.perTurn; i++) {
        const target = randomItem(game.targets);
        game.darts.push({
            ...target,
            point: randomPointAwayFrom(target, game.darts),
            thrownAt: start + i * (game.flight + THROW_PAUSE),
            flight: game.flight,
            shadow: game.shadows
        });
    }
    game.turn++;
    game.waiting = false;
    setPadEnabled(false);
    padEntry = '';
    showPadEntry();
    progressText.textContent = `${turnName(game.perTurn)} ${game.turn} / ${game.count}`;
    tallyText.textContent = `✓ ${game.correct}`;
    cancelAnimationFrame(animationFrame);
    animationFrame = requestAnimationFrame(animateTurn);
}

// Redraws every frame until the last dart has landed and settled.
function animateTurn(now) {
    if (!game) return;
    drawDartboard();

    const last = game.darts[game.darts.length - 1];
    if (!game.waiting && now >= landsAt(last)) {
        game.waiting = true;
        setPadEnabled(true);
    }
    if (now < settlesAt(last)) animationFrame = requestAnimationFrame(animateTurn);
}

// e.g. "T20 + 5 + D3 = 71"
function describeTurn(darts) {
    const total = darts.reduce((sum, dart) => sum + dart.score, 0);
    return { text: darts.map(dart => dart.label).join(' + '), total };
}

function checkAnswer(answer) {
    const { text, total } = describeTurn(game.darts);
    const right = answer === total;
    game.waiting = false;

    if (right) {
        game.correct++;
        tallyText.textContent = `✓ ${game.correct}`;
        padDisplay.className = 'right';
    } else {
        game.misses.push({ text, total, answer });
        padDisplay.textContent = `${text} = ${total}`;
        padDisplay.className = 'wrong';
    }

    const delay = right ? RIGHT_DELAY : WRONG_DELAY + game.perTurn * WRONG_DELAY_PER_DART;
    nextTurnTimer = setTimeout(() => {
        if (game.turn < game.count) throwTurn();
        else showResults();
    }, delay);
}

function showResults() {
    resultsWins.hidden = true;
    resultsScore.textContent = `${game.correct} / ${game.count} correct`;
    resultsList.replaceChildren(...game.misses.map(miss => {
        const item = document.createElement('li');
        item.textContent = `${miss.text} is ${miss.total}, you said ${miss.answer}`;
        return item;
    }));
    game = null;
    showScreen(resultsScreen);
}

function quitGame() {
    clearTimeout(nextTurnTimer);
    cancelAnimationFrame(animationFrame);
    game = null;
    // Leaving a team game's match goes back to its fixtures, unplayed
    const inTeamGame = Boolean(match?.sides);
    match = null;
    if (inTeamGame) showFixtures();
    else showScreen(homeScreen);
}

document.getElementById('quit').addEventListener('click', quitGame);
document.getElementById('menu').addEventListener('click', quitGame);
document.getElementById('again').addEventListener('click', () => replay());

// ---- 101, 301 and 501 on a real board ----

// Each player starts on 101, 301 or 501 and types the score of each visit (up
// to three darts) on the number pad. The first to reach exactly 0 wins.
// With double out the last dart must be a double or the bull. A visit that
// goes below 0, leaves 1 or, with double out, reaches 0 without a possible
// double finish is bust: it scores nothing.

// Each starting score keeps its own last options
function matchStorageKey(start) {
    return `darts-options-${start}`;
}

const matchDialog = document.getElementById('match-options');
const matchForm = matchDialog.querySelector('form');
const matchTitle = document.getElementById('match-title');
// The starting score of the game the dialog is open for
let matchStart = 501;

// What one dart can score: a miss, any single, double or treble, 25 and bull
const DART_SCORES = [0, 25, 50, ...SEGMENT_NUMBERS.flatMap(n => [n, n * 2, n * 3])];
const DOUBLE_SCORES = [50, ...SEGMENT_NUMBERS.map(n => n * 2)];

function sums(first, second) {
    const totals = new Set();
    first.forEach(a => second.forEach(b => totals.add(a + b)));
    return totals;
}

const TWO_DART_SCORES = sums(DART_SCORES, DART_SCORES);
// Totals three darts can score. Rules out 163, 166, 169, 172, 173, 175,
// 176, 178 and 179.
const VISIT_SCORES = sums(TWO_DART_SCORES, DART_SCORES);
// Totals a visit can finish on with a double last. The highest is 170, and
// it rules out 159, 162, 163, 165, 166, 168 and 169.
const DOUBLE_FINISHES = sums(TWO_DART_SCORES, DOUBLE_SCORES);

// The usual double-out checkout for every finish from 170 down to 2, as on
// a checkout chart: fewest darts, and finishing on a favourite double.
const DOUBLE_OUT_CHECKOUTS = Object.fromEntries(Object.entries({
    170: 'T20 T20 Bull', 167: 'T20 T19 Bull', 164: 'T20 T18 Bull', 161: 'T20 T17 Bull',
    160: 'T20 T20 D20', 158: 'T20 T20 D19', 157: 'T20 T19 D20', 156: 'T20 T20 D18',
    155: 'T20 T19 D19', 154: 'T20 T18 D20', 153: 'T20 T19 D18', 152: 'T20 T20 D16',
    151: 'T20 T17 D20', 150: 'T20 T18 D18', 149: 'T20 T19 D16', 148: 'T20 T16 D20',
    147: 'T20 T17 D18', 146: 'T20 T18 D16', 145: 'T20 T15 D20', 144: 'T20 T20 D12',
    143: 'T20 T17 D16', 142: 'T20 T14 D20', 141: 'T20 T19 D12', 140: 'T20 T20 D10',
    139: 'T20 T13 D20', 138: 'T20 T18 D12', 137: 'T20 T19 D10', 136: 'T20 T20 D8',
    135: 'T20 T17 D12', 134: 'T20 T14 D16', 133: 'T20 T19 D8', 132: 'T20 T16 D12',
    131: 'T20 T13 D16', 130: 'T20 T20 D5', 129: 'T19 T16 D12', 128: 'T18 T14 D16',
    127: 'T20 T17 D8', 126: 'T19 T19 D6', 125: '25 T20 D20', 124: 'T20 T16 D8',
    123: 'T19 T16 D9', 122: 'T18 T20 D4', 121: 'T20 T11 D14', 120: 'T20 20 D20',
    119: 'T19 T12 D13', 118: 'T20 18 D20', 117: 'T20 17 D20', 116: 'T20 16 D20',
    115: 'T20 15 D20', 114: 'T20 14 D20', 113: 'T20 13 D20', 112: 'T20 12 D20',
    111: 'T20 19 D16', 110: 'T20 Bull', 109: 'T20 9 D20', 108: 'T20 16 D16',
    107: 'T19 Bull', 106: 'T20 10 D18', 105: 'T20 13 D16', 104: 'T18 Bull',
    103: 'T20 3 D20', 102: 'T20 10 D16', 101: 'T17 Bull', 100: 'T20 D20',
    99: 'T19 10 D16', 98: 'T20 D19', 97: 'T19 D20', 96: 'T20 D18', 95: 'T19 D19',
    94: 'T18 D20', 93: 'T19 D18', 92: 'T20 D16', 91: 'T17 D20', 90: 'T20 D15',
    89: 'T19 D16', 88: 'T16 D20', 87: 'T17 D18', 86: 'T18 D16', 85: 'T15 D20',
    84: 'T20 D12', 83: 'T17 D16', 82: 'Bull D16', 81: 'T19 D12', 80: 'T20 D10',
    79: 'T19 D11', 78: 'T18 D12', 77: 'T19 D10', 76: 'T20 D8', 75: 'T17 D12',
    74: 'T14 D16', 73: 'T19 D8', 72: 'T16 D12', 71: 'T13 D16', 70: 'T18 D8',
    69: 'T19 D6', 68: 'T20 D4', 67: 'T17 D8', 66: 'T10 D18', 65: '25 D20',
    64: 'T16 D8', 63: 'T13 D12', 62: 'T10 D16', 61: 'T15 D8', 60: '20 D20',
    59: '19 D20', 58: '18 D20', 57: '17 D20', 56: '16 D20', 55: '15 D20',
    54: '14 D20', 53: '13 D20', 52: '20 D16', 51: '19 D16', 50: 'Bull',
    49: '17 D16', 48: '16 D16', 47: '15 D16', 46: '6 D20', 45: '13 D16',
    44: '12 D16', 43: '11 D16', 42: '10 D16', 41: '9 D16', 40: 'D20',
    39: '7 D16', 38: 'D19', 37: '5 D16', 36: 'D18', 35: '3 D16', 34: 'D17',
    33: '1 D16', 32: 'D16', 31: '15 D8', 30: 'D15', 29: '13 D8', 28: 'D14',
    27: '11 D8', 26: 'D13', 25: '9 D8', 24: 'D12', 23: '7 D8', 22: 'D11',
    21: '5 D8', 20: 'D10', 19: '3 D8', 18: 'D9', 17: '1 D8', 16: 'D8',
    15: '7 D4', 14: 'D7', 13: '5 D4', 12: 'D6', 11: '3 D4', 10: 'D5',
    9: '1 D4', 8: 'D4', 7: '3 D2', 6: 'D3', 5: '1 D2', 4: 'D2', 3: '1 D1', 2: 'D1'
}).map(([score, route]) => [score, route.split(' ')]));

// Every dart as a label and score, highest first, to set up a finish
const LABELLED_DARTS = [
    ...SEGMENT_NUMBERS.flatMap(n => [[`T${n}`, n * 3], [`D${n}`, n * 2], [`${n}`, n]]),
    ['Bull', 50], ['25', 25]
].sort((a, b) => b[1] - a[1]);
// The last dart of a single-out finish, the plainest bed first: 18, not D9 or T6
const bedRank = ([label]) => ({ D: 1, T: 2 })[label[0]] ?? 0;
const FINISHING_DARTS = [...LABELLED_DARTS].sort((a, b) => bedRank(a) - bedRank(b));

// Exactly `darts` darts that score `score`, the highest first, or null
function finishIn(score, darts) {
    if (darts === 1) {
        const last = FINISHING_DARTS.find(([, value]) => value === score);
        return last ? [last[0]] : null;
    }
    for (const [label, value] of LABELLED_DARTS) {
        const rest = value < score && finishIn(score - value, darts - 1);
        if (rest) return [label, ...rest];
    }
    return null;
}

// The darts to finish on `remaining` in as few as possible, or null if it
// can't be done in a visit
function checkout(remaining) {
    if (match.doubleOut) return DOUBLE_OUT_CHECKOUTS[remaining] ?? null;
    if (!VISIT_SCORES.has(remaining)) return null;
    for (let darts = 1; darts <= 3; darts++) {
        const route = finishIn(remaining, darts);
        if (route) return route;
    }
    return null;
}

function readMatchOptions() {
    const { elements } = matchForm;
    return {
        players: Number([...elements.players].find(radio => radio.checked).value),
        doubleOut: elements.doubleOut.checked
    };
}

const defaultMatchOptions = readMatchOptions();

function showMatchOptions(options) {
    const { elements } = matchForm;
    const radios = [...elements.players];
    const radio = radios.find(r => Number(r.value) === options.players)
        ?? radios.find(r => Number(r.value) === defaultMatchOptions.players);
    radio.checked = true;
    elements.doubleOut.checked = Boolean(options.doubleOut);
}

document.querySelectorAll('[data-start]').forEach(button => {
    button.addEventListener('click', () => {
        matchStart = Number(button.dataset.start);
        matchTitle.textContent = matchStart;
        showMatchOptions(loadSaved(matchStorageKey(matchStart), defaultMatchOptions));
        matchDialog.showModal();
    });
});

matchForm.addEventListener('submit', event => {
    if (event.submitter?.value !== 'ok') return;
    const options = readMatchOptions();
    save(matchStorageKey(matchStart), options);
    // A new game from the menu starts the win tally afresh; Play again keeps it
    saveWins(matchStart, {});
    startMatch({ ...options, start: matchStart });
});

// `starter` is the player who throws first. Play again passes it on to the
// next player, as players take turns to start legs.
// In a team game each "player" is a side: `sides` holds the names throwing
// for each, in turn, `fixture` the index of the match in teamGame.fixtures.
function startMatch({ start, players, doubleOut, starter = 0, sides = null, fixture = null }) {
    replay = () => startMatch({ start, players, doubleOut, starter: (starter + 1) % players });
    game = null;
    // Everything else is worked out from the visits, so undo just drops the last one
    match = { start, players, doubleOut, starter, sides, fixture, visits: [] };
    padEntry = '';
    setPadEnabled(true);
    showGameScreen(true);
    showMatch();
}

// Player names, set by clicking a name on the scoreboard. Shared by 101,
// 301 and 501 and kept between games. A blank name means "Player N".
const NAMES_STORAGE_KEY = 'darts-player-names';

function loadNames() {
    const { names } = loadSaved(NAMES_STORAGE_KEY, { names: [] });
    return Array.isArray(names) ? names.map(name => (typeof name === 'string' ? name : '')) : [];
}

// Games won by each player name, kept separately for 101, 301 and 501, as
// { 101: { name: wins }, 301: { name: wins }, 501: { name: wins } }. Only games with two or
// more players count. Wins go by name, so they follow a player whichever
// seat they're in. OK in the options dialog clears the tally for that
// game, so it only counts games played back to back with Play again.
const WINS_STORAGE_KEY = 'darts-match-wins';

function loadWins(start) {
    const tally = loadSaved(WINS_STORAGE_KEY, {})[start];
    return tally && typeof tally === 'object' ? tally : {};
}

function saveWins(start, tally) {
    save(WINS_STORAGE_KEY, { ...loadSaved(WINS_STORAGE_KEY, {}), [start]: tally });
}

function recordWin(start, name) {
    const tally = loadWins(start);
    tally[name] = (tally[name] ?? 0) + 1;
    saveWins(start, tally);
}

// The bands for counting big visits. They don't overlap: a 140 counts as
// a 140+, not a 100+. Busts don't count.
const HIGH_BANDS = [100, 140, 180];

// A player's visits in each band, as [100+, 140+, 180]
function highCounts(player) {
    const counts = HIGH_BANDS.map(() => 0);
    match.visits.forEach(({ player: p, score, bust }) => {
        if (p !== player || bust) return;
        const band = HIGH_BANDS.findLastIndex(min => score >= min);
        if (band >= 0) counts[band]++;
    });
    return counts;
}

// The counts as a list, one band a line
function highsList(counts) {
    const list = element('ul', 'highs', '');
    list.append(...HIGH_BANDS.map((min, band) => element('li', '', `${min === 180 ? '180' : `${min}+`}: ${counts[band]}`)));
    return list;
}

function winsText(wins) {
    return wins === 1 ? '1 win' : `${wins} wins`;
}

function playerName(player) {
    if (match?.sides) return teamGame.teams[player].name;
    return loadNames()[player] || `Player ${player + 1}`;
}

function setPlayerName(player, name) {
    const names = loadNames();
    names[player] = name;
    save(NAMES_STORAGE_KEY, { names });
}

// Swaps the name for a text field. Enter or clicking away keeps the new
// name, Escape keeps the old one.
function editName(player, button) {
    const input = document.createElement('input');
    input.className = 'name';
    input.maxLength = 20;
    input.value = loadNames()[player] ?? '';
    input.placeholder = `Player ${player + 1}`;
    input.setAttribute('aria-label', `Player ${player + 1} name`);

    let done = false;
    const finish = keep => {
        if (done) return;
        done = true;
        if (keep) setPlayerName(player, input.value.trim());
        if (match) showMatch();
    };
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') finish(true);
        else if (event.key === 'Escape') finish(false);
        else return;
        event.preventDefault();
    });
    input.addEventListener('blur', () => finish(true));

    button.replaceWith(input);
    input.focus();
    input.select();
}

function currentPlayer() {
    if (match.sides) return teamOrder()[match.visits.length % teamOrder().length];
    return (match.starter + match.visits.length) % match.players;
}

// The sides' visits in one round of a team game, as side indexes: each
// side's first player, then each side's second, and so on. A side that's
// short misses its missing players' goes, so in a 2v1 the pair throws twice
// for every visit of the single player (A1 B1 A2, A1 B1 A2 ...).
function teamOrder() {
    const sides = [match.starter, 1 - match.starter];
    const size = Math.max(...match.sides.map(names => names.length));
    return Array.from({ length: size }, (_, k) => sides.filter(side => k < match.sides[side].length)).flat();
}

// Who throws next for a side in a team game: its players take turns
function thrower(side) {
    const names = match.sides[side];
    const visits = match.visits.filter(visit => visit.player === side).length;
    return names[visits % names.length];
}

function playerStats(player) {
    const visits = match.visits.filter(visit => visit.player === player);
    const scored = visits.reduce((sum, visit) => sum + (visit.bust ? 0 : visit.score), 0);
    return { remaining: match.start - scored, scored, darts: visits.length * 3, last: visits.at(-1) };
}

// Points per three darts. Every visit counts as three darts, the finishing one too.
function average({ scored, darts }) {
    return darts ? (scored / darts * 3).toFixed(1) : '–';
}

function isBust(score, remaining) {
    const left = remaining - score;
    if (left < 0) return true;
    if (!match.doubleOut) return false;
    return left === 1 || (left === 0 && !DOUBLE_FINISHES.has(score));
}

function submitVisit(score) {
    const player = currentPlayer();
    const { remaining } = playerStats(player);
    const bust = isBust(score, remaining);
    match.visits.push({ player, score, bust });
    padEntry = '';

    if (!bust && score === remaining) {
        showMatchResults(player);
        return;
    }
    showMatch();
    if (bust) {
        padDisplay.textContent = `Bust, ${playerName(player)} stays on ${remaining}`;
        padDisplay.className = 'wrong';
    }
}

function undoVisit() {
    if (!match?.visits.length) return;
    match.visits.pop();
    padEntry = '';
    showMatch();
}

undoButton.addEventListener('click', undoVisit);

function element(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
}

function nameButton(player) {
    // Team names are set when the game is drawn
    if (match.sides) return element('div', 'name', playerName(player));
    const button = element('button', 'name', playerName(player));
    button.title = 'Change name';
    button.addEventListener('click', () => editName(player, button));
    return button;
}

function showMatch() {
    const current = currentPlayer();
    scoreboard.replaceChildren(...Array.from({ length: match.players }, (_, player) => {
        const stats = playerStats(player);
        const last = stats.last ? (stats.last.bust ? 'Bust' : stats.last.score) : '–';
        const card = element('div', player === current ? 'player active' : 'player', '');
        const summary = element('div', 'summary', '');
        summary.append(
            nameButton(player),
            element('div', 'remaining', stats.remaining),
            element('div', 'stats', `Avg ${average(stats)} · Last ${last}`)
        );
        // A side's players, the next to throw picked out
        if (match.sides && match.sides[player].length > 1) {
            const next = thrower(player);
            const names = element('div', 'throwers', '');
            names.append(...match.sides[player].map(name => element('span', name === next ? 'next' : '', name)));
            summary.append(names);
        } else if (match.sides) {
            summary.append(element('div', 'throwers', match.sides[player][0]));
        }
        if (match.players > 1 && !match.sides) {
            summary.append(element('div', 'wins', winsText(loadWins(match.start)[playerName(player)] ?? 0)));
        }
        // On a finish, the usual checkout runs down the left of the card.
        // With double out, clicking it opens the checkout dialog for the
        // score, which works out double-out routes.
        const route = checkout(stats.remaining);
        if (route) {
            const darts = route.map(dart => element('span', '', dart));
            const list = element(match.doubleOut ? 'button' : 'div', 'checkout', '');
            list.setAttribute('aria-label', `Checkout ${route.join(' ')}`);
            if (match.doubleOut) {
                list.title = 'Show every checkout';
                list.addEventListener('click', () => showRoutes(stats.remaining));
            }
            list.append(...darts);
            card.append(list);
        }
        card.append(summary);
        return card;
    }));

    const visit = Math.floor(match.visits.length / match.players) + 1;
    progressText.textContent = match.sides
        ? `${match.start} · ${thrower(current)} to throw`
        : match.players === 1
            ? `${match.start} · Visit ${visit}`
            : `${match.start} · ${playerName(current)} to throw`;
    undoButton.disabled = match.visits.length === 0;
    showPadEntry();
}

function showMatchResults(winner) {
    if (match.sides) {
        finishFixture(match.fixture, winner, playerStats(1 - winner).remaining);
        match = null;
        showFixtures();
        return;
    }
    const stats = Array.from({ length: match.players }, (_, player) => playerStats(player));
    resultsScore.textContent = match.players === 1
        ? `Checked out in ${stats[0].darts} darts`
        : `${playerName(winner)} wins`;
    resultsList.replaceChildren(...stats.map((s, player) => {
        const left = s.remaining ? `, ${s.remaining} left` : '';
        const name = match.players === 1 ? '' : `${playerName(player)}: `;
        const item = element('li', '', `${name}${average(s)} average, ${s.darts} darts${left}`);
        item.append(highsList(highCounts(player)));
        return item;
    }));
    resultsWins.hidden = match.players === 1;
    if (match.players > 1) {
        recordWin(match.start, playerName(winner));
        const names = Array.from({ length: match.players }, (_, player) => playerName(player));
        showWins(match.start, names);
    }
    match = null;
    showScreen(resultsScreen);
}

// The win tally for `start` on the results screen, most wins first, with
// the leaders (more than one on a tie) picked out. `names`, the players in
// the game just played, are listed even without a win.
const winsTitle = document.getElementById('wins-title');
const winsList = document.getElementById('wins-list');
let winsStart = 501;
let winsNames = [];

function showWins(start, names) {
    winsStart = start;
    winsNames = names;
    const tally = loadWins(start);
    names.forEach(name => { tally[name] ??= 0; });
    const ranked = Object.entries(tally).sort(([, a], [, b]) => b - a);
    const most = ranked[0]?.[1] ?? 0;
    winsTitle.textContent = `${start} wins`;
    winsList.replaceChildren(...ranked.map(([name, wins]) => {
        const item = element('li', wins === most ? 'leader' : '', '');
        item.append(element('span', 'name', name), element('span', 'count', winsText(wins)));
        return item;
    }));
}

document.getElementById('wins-reset').addEventListener('click', () => {
    if (!confirm(`Reset everyone's ${winsStart} wins to 0?`)) return;
    saveWins(winsStart, {});
    showWins(winsStart, winsNames);
});

// ---- Team game ----

// Two teams of 8, or more with reserves. Before each round you drag who's
// playing (8 at most) into place, picking partners if you like, then the sides
// are drawn at random: 2 fours at 801, 4 pairs at 601 and 8 singles at 501,
// every match one leg, double out. A team that's short plays 4v3 or 2v1,
// and gives away a singles match. A side's players take turns to throw.
// Each match won is a point.
const TEAM_SIZE = 8;
const TEAM_ROUNDS = [
    { name: 'Fours', start: 801, size: 4 },
    { name: 'Pairs', start: 601, size: 2 },
    { name: 'Singles', start: 501, size: 1 }
];
// The last names entered, to fill the dialog next time
const TEAMS_STORAGE_KEY = 'darts-team-names';
// The game in progress, kept so a reload doesn't lose the night's results
const TEAM_GAME_STORAGE_KEY = 'darts-team-game';

const teamDialog = document.getElementById('team-game');
const teamForm = teamDialog.querySelector('form');
const teamFields = document.getElementById('team-fields');
const fixturesScore = document.getElementById('fixtures-score');
const fixturesList = document.getElementById('fixtures-list');
const fixturesNext = document.getElementById('fixtures-next');

// { teams: [{ name, players }], out, groups, fixtures: [{ round, start, sides, winner, left, walkover }] },
// or null. Fixtures are added a round at a time as each is drawn. `out`
// holds, for each team, the indexes of the players not playing; it carries
// over to the next round. `groups` holds, for each team, a side letter by
// player index ('' or missing for any side), to put players together in
// the next round; it's cleared once that round is drawn. `winner` is 0 or 1 once played, `left` the
// loser's score left (null for a walkover).
const savedTeamGame = loadSaved(TEAM_GAME_STORAGE_KEY, { out: [[], []], groups: [[], []] });
let teamGame = Array.isArray(savedTeamGame.fixtures) ? savedTeamGame : null;

// Whether the next round's picker is open. Once a round has been drawn it
// starts closed, and the chevron by the round's name opens it.
let pickerOpen = false;

function saveTeamGame() {
    save(TEAM_GAME_STORAGE_KEY, teamGame);
}

// A player's name field. The first 8 must be filled in; more are reserves,
// and left blank they're dropped.
function playerInput(side, i) {
    const input = document.createElement('input');
    input.required = i < TEAM_SIZE;
    input.maxLength = 20;
    input.placeholder = i < TEAM_SIZE ? `Player ${i + 1}` : `Player ${i + 1} (optional)`;
    input.setAttribute('aria-label', `${side} player ${i + 1}`);
    return input;
}

// A red bin, for the button that removes a player
function binIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3');
    svg.append(path);
    return svg;
}

// Removes a team's player `i`: the names below move up one, and the last
// field goes if it's a reserve (the first TEAM_SIZE always stay)
function removePlayer(team, i) {
    const { players } = teamInputs[team];
    players.slice(i).forEach((input, j) => {
        input.value = players[i + j + 1]?.value ?? '';
        input.setCustomValidity('');
    });
    if (players.length > TEAM_SIZE) setPlayerCount(team, players.length - 1);
}

// Adds or removes player fields at the end of a team, to have `count`.
// Each field sits in a row with its bin button.
function setPlayerCount(team, count) {
    const { side, players, addButton } = teamInputs[team];
    while (players.length < count) {
        const input = playerInput(side, players.length);
        const row = element('div', 'player-row', '');
        const bin = element('button', 'remove-player', '');
        bin.type = 'button';
        bin.title = 'Remove player';
        bin.setAttribute('aria-label', `Remove ${side.toLowerCase()} player ${players.length + 1}`);
        bin.append(binIcon());
        bin.addEventListener('click', () => removePlayer(team, players.indexOf(input)));
        row.append(input, bin);
        addButton.before(row);
        players.push(input);
    }
    while (players.length > count) players.pop().parentElement.remove();
}

// A field for each team's name and its players, with a button for more
const teamInputs = ['Home', 'Away'].map((side, team) => {
    const fieldset = element('fieldset', 'team', '');
    const name = document.createElement('input');
    name.required = true;
    name.maxLength = 20;
    name.className = 'team-name';
    name.setAttribute('aria-label', `${side} team name`);
    name.placeholder = `${side} team`;
    const legend = element('legend', '', '');
    legend.append(name);
    const players = [];
    const addButton = element('button', 'add-player', '+ Add player');
    addButton.type = 'button';
    addButton.addEventListener('click', () => {
        setPlayerCount(team, players.length + 1);
        players.at(-1).focus();
    });
    fieldset.append(legend, addButton);
    teamFields.append(fieldset);
    return { side, name, players, addButton };
});
teamInputs.forEach((_, team) => setPlayerCount(team, TEAM_SIZE));

// Enter moves on to the next field (home team, its players, then the away
// team) rather than submitting the form, which would press the first
// button, the ✕. The last field just closes the keyboard.
teamFields.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT') return;
    event.preventDefault();
    const inputs = [...teamFields.querySelectorAll('input')];
    const next = inputs[inputs.indexOf(event.target) + 1];
    if (next) next.focus();
    else event.target.blur();
});
teamFields.addEventListener('focusin', event => {
    // Phones label the Enter key Next, or Done on the last field
    const inputs = [...teamFields.querySelectorAll('input')];
    if (event.target.tagName === 'INPUT') event.target.enterKeyHint = event.target === inputs.at(-1) ? 'done' : 'next';
});

// Between the two teams: swaps their names and players, so the away team
// becomes the home team
const swapButton = element('button', 'swap', '⇄');
swapButton.type = 'button';
swapButton.title = 'Swap home and away';
swapButton.setAttribute('aria-label', 'Swap home and away');
swapButton.addEventListener('click', () => {
    const [home, away] = teamInputs;
    // Both teams need as many fields as the bigger one first
    const count = Math.max(home.players.length, away.players.length);
    [0, 1].forEach(team => setPlayerCount(team, count));
    [home.name, ...home.players].forEach((input, i) => {
        const other = [away.name, ...away.players][i];
        [input.value, other.value] = [other.value, input.value];
        [input, other].forEach(field => field.setCustomValidity(''));
    });
});
teamFields.insertBefore(swapButton, teamFields.lastElementChild);

function showTeamDialog() {
    const { teams } = loadSaved(TEAMS_STORAGE_KEY, { teams: [] });
    teamInputs.forEach(({ side, name, players }, team) => {
        const saved = Array.isArray(teams) ? teams[team] : null;
        name.value = saved?.name ?? side;
        const names = Array.isArray(saved?.players) ? saved.players : [];
        setPlayerCount(team, Math.max(TEAM_SIZE, names.length));
        players.forEach((input, i) => { input.value = saved?.players?.[i] ?? ''; });
    });
    // Continue goes back to a game with matches still to play
    document.getElementById('team-continue').hidden = !teamGameUnfinished();
    teamDialog.showModal();
}

function shuffled(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

// How many players each of a round's sides gets from `count` playing:
// as even as possible, the bigger sides first, so with 7 players fours are
// 4 and 3, and pairs 2, 2, 2 and 1. A side of 0 gives the match away.
function sideSizes(round, count) {
    const matches = TEAM_SIZE / round.size;
    const base = Math.floor(count / matches);
    return Array.from({ length: matches }, (_, i) => base + (i < count % matches ? 1 : 0));
}

// The players playing in the next round for each team
function playing(team) {
    return teamGame.teams[team].players.filter((_, i) => !teamGame.out[team].includes(i));
}

function roundDrawn(roundIndex) {
    return teamGame.fixtures.some(f => f.round === roundIndex);
}

// The letters a team can put players together under in a round, one per side
function sideLetters(round) {
    return Array.from({ length: TEAM_SIZE / round.size }, (_, i) => String.fromCharCode(65 + i));
}

// A team's sides for a round, biggest first: players put together under a
// letter share a side, the biggest group taking the biggest side, and the
// rest are shuffled into the places left. { sides } or { error }.
function teamSides(round, team) {
    const names = teamGame.teams[team].players;
    const indexes = names.map((_, i) => i).filter(i => !teamGame.out[team].includes(i));
    const slots = sideSizes(round, indexes.length).map(size => ({ size, names: [] }));
    const groups = new Map();
    indexes.forEach(i => {
        const letter = round.size > 1 ? teamGame.groups[team]?.[i] : '';
        if (letter) groups.set(letter, [...(groups.get(letter) ?? []), i]);
    });
    const fixed = [...groups].sort(([, a], [, b]) => b.length - a.length);
    for (const [i, [letter, group]] of fixed.entries()) {
        // Sides and groups are both biggest first, so if this doesn't fit, nothing does
        if (group.length > slots[i].size) {
            return { error: `${teamGame.teams[team].name} has too many in ${letter}, ${slots[i].size} at most` };
        }
        slots[i].names = group.map(index => names[index]);
    }
    const grouped = fixed.flatMap(([, group]) => group);
    const rest = shuffled(indexes.filter(i => !grouped.includes(i)).map(i => names[i]));
    slots.forEach(slot => slot.names.push(...rest.splice(0, slot.size - slot.names.length)));
    return { sides: slots.map(slot => slot.names) };
}

// A round's matches. Each team's sides are shuffled, so who they play is
// random, but kept biggest first, so short sides still meet each other.
// A side with no one loses by a walkover, and a match neither team can
// field isn't played.
function drawRound(roundIndex) {
    const round = TEAM_ROUNDS[roundIndex];
    const results = [0, 1].map(team => teamSides(round, team));
    if (results.some(result => result.error)) return;
    const sides = results.map(({ sides }) => shuffled(sides).sort((a, b) => b.length - a.length));
    teamGame.groups = [[], []];
    sides[0].forEach((home, i) => {
        const away = sides[1][i];
        if (!home.length && !away.length) return;
        const walkover = !home.length || !away.length;
        teamGame.fixtures.push({
            round: roundIndex,
            start: round.start,
            sides: [home, away],
            winner: walkover ? (home.length ? 0 : 1) : null,
            left: null,
            walkover
        });
    });
    pickerOpen = false;
    saveTeamGame();
    showFixtures();
}

function teamGameFinished() {
    return TEAM_ROUNDS.every((_, r) => roundDrawn(r)) && teamGame.fixtures.every(f => f.winner !== null);
}

// A game with rounds still to draw or matches still to play
function teamGameUnfinished() {
    return Boolean(teamGame) && !teamGameFinished();
}

teamForm.addEventListener('submit', event => {
    if (event.submitter?.value === 'continue') {
        showFixtures();
        return;
    }
    if (event.submitter?.value !== 'ok') return;
    // Cancelling the confirm keeps the dialog open
    if (teamGameUnfinished() && teamGame.fixtures.some(f => f.winner !== null && !f.walkover)
        && !confirm('Start a new game? The results so far will be lost.')) {
        event.preventDefault();
        return;
    }
    const teams = teamInputs.map(({ name, players }) => ({
        name: name.value.trim(),
        players: players.map(input => input.value.trim()).filter(Boolean)
    }));
    save(TEAMS_STORAGE_KEY, { teams });
    // The first 8 are playing to start with, reserves aren't
    const reserves = team => team.players.map((_, i) => i).filter(i => i >= TEAM_SIZE);
    teamGame = { teams, out: teams.map(reserves), groups: [[], []], fixtures: [] };
    saveTeamGame();
    showFixtures();
});

// Blank names (just spaces) would pass `required`, so they're caught here
teamForm.addEventListener('input', event => {
    const input = event.target;
    // Reserves can be left blank
    input.setCustomValidity(input.value.trim() || !input.required ? '' : 'Enter a name');
});

function teamScore() {
    return [0, 1].map(team => teamGame.fixtures.filter(f => f.winner === team).length);
}

function playFixture(index) {
    const fixture = teamGame.fixtures[index];
    // The teams take turns to throw first
    startMatch({ start: fixture.start, players: 2, doubleOut: true, starter: index % 2, sides: fixture.sides, fixture: index });
}

function finishFixture(index, winner, left) {
    Object.assign(teamGame.fixtures[index], { winner, left });
    saveTeamGame();
}

// The score so far and every match, round by round. Unplayed matches can
// be played in any order; Play next takes the first.
function showFixtures({ keepScroll = false } = {}) {
    const [home, away] = teamGame.teams;
    const score = teamScore();
    const next = teamGame.fixtures.findIndex(f => f.winner === null);
    const finished = teamGameFinished();
    if (finished) {
        fixturesScore.textContent = score[0] === score[1]
            ? `Draw, ${score[0]}–${score[1]}`
            : `${teamGame.teams[score[0] > score[1] ? 0 : 1].name} win ${Math.max(...score)}–${Math.min(...score)}`;
    } else {
        fixturesScore.textContent = `${home.name} ${score[0]}–${score[1]} ${away.name}`;
    }
    fixturesScore.className = finished ? 'final' : '';

    // Rounds are drawn in order, so only the first undrawn one can be
    const toDraw = TEAM_ROUNDS.findIndex((_, r) => !roundDrawn(r));
    fixturesList.replaceChildren(...TEAM_ROUNDS.map((round, roundIndex) => {
        const section = element('section', '', '');
        const heading = element('h2', '', `${round.name} · ${round.start}`);
        section.append(heading);
        if (roundIndex === toDraw) {
            // The first round has nothing else to show, so its picker is
            // always open; later ones open from the chevron
            if (roundIndex === 0) {
                section.append(roundPicker(roundIndex));
                return section;
            }
            const toggle = element('button', 'pick-toggle', '');
            toggle.type = 'button';
            toggle.setAttribute('aria-expanded', String(pickerOpen));
            toggle.setAttribute('aria-label', pickerOpen ? 'Hide team picker' : 'Pick the teams');
            toggle.title = toggle.getAttribute('aria-label');
            toggle.append(chevronIcon());
            toggle.addEventListener('click', () => {
                pickerOpen = !pickerOpen;
                showFixtures({ keepScroll: true });
                fixturesList.querySelector('.pick-toggle')?.focus();
            });
            heading.append(toggle);
            section.append(pickerOpen ? roundPicker(roundIndex) : element('p', 'undrawn', 'Not drawn yet'));
            return section;
        }
        if (!roundDrawn(roundIndex)) {
            section.append(element('p', 'undrawn', 'Drawn after the round before'));
            return section;
        }
        const list = element('ol', '', '');
        teamGame.fixtures.forEach((fixture, index) => {
            if (fixture.round !== roundIndex) return;
            const played = fixture.winner !== null;
            const row = element(played ? 'div' : 'button', 'fixture', '');
            const side = team => {
                const cell = element('span', fixture.winner === team ? 'side won' : 'side', '');
                const names = fixture.sides[team];
                cell.append(...(names.length ? names : ['—']).map(name => element('span', '', name)));
                return cell;
            };
            if (fixture.walkover) {
                const result = element('span', 'result', 'w/o');
                result.title = `${teamGame.teams[1 - fixture.winner].name} had no one to play`;
                row.append(side(0), result, side(1));
                const item = element('li', '', '');
                item.append(row);
                list.append(item);
                return;
            }
            const result = element('span', 'result', played ? `${fixture.left} left` : 'v');
            if (played) result.title = `${teamGame.teams[1 - fixture.winner].name} had ${fixture.left} left`;
            row.append(side(0), result, side(1));
            if (!played) {
                row.type = 'button';
                row.title = 'Play this match';
                row.addEventListener('click', () => playFixture(index));
            }
            const item = element('li', '', '');
            item.append(row);
            list.append(item);
        });
        section.append(list);
        return section;
    }));

    fixturesNext.hidden = next === -1;
    fixturesNext.onclick = () => playFixture(next);
    showScreen(fixturesScreen);
    if (!keepScroll) window.scrollTo(0, 0);
}

// A small downward chevron, turned up by CSS while the picker is open
function chevronIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 9l6 6 6-6');
    svg.append(path);
    return svg;
}

// Where each team's players are for a round, as zones to drag them
// between: playing on any side, on a given side (fours and pairs, to put
// players together), or not playing. Also the matches that makes and the
// button to draw them. Changes are saved as they're made.
function roundPicker(roundIndex) {
    const round = TEAM_ROUNDS[roundIndex];
    const picker = element('div', 'picker', '');
    const teams = element('div', 'pick-teams', '');
    const shape = element('p', 'shape', '');
    const draw = element('button', 'primary draw', `Draw ${round.name.toLowerCase()}`);
    draw.type = 'button';
    draw.addEventListener('click', () => drawRound(roundIndex));
    teamGame.groups ??= [[], []];
    // A player picked up by a click (or Enter), to be put down by clicking a zone
    let selected = null;

    const zoneOf = (team, i) => teamGame.out[team].includes(i) ? 'out' : (round.size > 1 && teamGame.groups[team][i]) || '';

    const moveTo = (team, i, zone) => {
        teamGame.out[team] = teamGame.out[team].filter(index => index !== i);
        if (zone === 'out') teamGame.out[team].push(i);
        teamGame.groups[team][i] = zone === 'out' ? '' : zone;
        selected = null;
        saveTeamGame();
        render();
    };

    // A side takes the round's size at most; the other zones take anyone
    const canTake = (team, zone, i) => zone === '' || zone === 'out' || zoneOf(team, i) === zone
        || teamGame.teams[team].players.filter((_, j) => zoneOf(team, j) === zone).length < round.size;

    const update = () => {
        const counts = [0, 1].map(team => playing(team).length);
        const [home, away] = counts.map(count => sideSizes(round, Math.min(count, TEAM_SIZE)));
        const matches = home.map((size, i) => [size, away[i]]).filter(([a, b]) => a || b);
        shape.textContent = matches.map(([a, b]) => (a && b ? `${a}v${b}` : `${a}v${b} w/o`)).join(' · ');
        draw.disabled = counts.includes(0) || counts.some(count => count > TEAM_SIZE);
        if (counts.includes(0)) shape.textContent = 'Each team needs someone playing';
        counts.forEach((count, team) => {
            if (count > TEAM_SIZE) shape.textContent = `${teamGame.teams[team].name} has ${count} playing, ${TEAM_SIZE} at most`;
        });
        if (draw.disabled) return;
        const error = [0, 1].map(team => teamSides(round, team).error).find(Boolean);
        if (error) {
            shape.textContent = error;
            draw.disabled = true;
        }
    };

    // Drags a player's chip with the pointer (mouse or touch), dropping it
    // on the zone under the pointer. A press that doesn't move is a click.
    const dragChip = (chip, team, i, event) => {
        if (event.button !== 0) return;
        const start = { x: event.clientX, y: event.clientY };
        const rect = chip.getBoundingClientRect();
        let ghost = null;
        let over = null;
        chip.setPointerCapture(event.pointerId);
        const zoneAt = (x, y) => {
            const zone = document.elementFromPoint(x, y)?.closest('.zone');
            return zone && Number(zone.dataset.team) === team ? zone : null;
        };
        const move = e => {
            if (!ghost && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
            if (!ghost) {
                ghost = chip.cloneNode(true);
                ghost.classList.add('ghost');
                ghost.style.width = `${rect.width}px`;
                document.body.append(ghost);
                chip.classList.add('dragging');
            }
            ghost.style.left = `${e.clientX - (start.x - rect.left)}px`;
            ghost.style.top = `${e.clientY - (start.y - rect.top)}px`;
            over?.classList.remove('over', 'full');
            over = zoneAt(e.clientX, e.clientY);
            over?.classList.add(canTake(team, over.dataset.zone, i) ? 'over' : 'full');
        };
        const end = e => {
            chip.removeEventListener('pointermove', move);
            chip.removeEventListener('pointerup', end);
            chip.removeEventListener('pointercancel', end);
            over?.classList.remove('over', 'full');
            if (!ghost) {
                if (e.type === 'pointerup') {
                    selected = selected?.team === team && selected.i === i ? null : { team, i };
                    render();
                }
                return;
            }
            ghost.remove();
            chip.classList.remove('dragging');
            const zone = e.type === 'pointerup' ? zoneAt(e.clientX, e.clientY) : null;
            if (zone && canTake(team, zone.dataset.zone, i)) moveTo(team, i, zone.dataset.zone);
        };
        chip.addEventListener('pointermove', move);
        chip.addEventListener('pointerup', end);
        chip.addEventListener('pointercancel', end);
    };

    const render = () => {
        // The sides first, then the players to place below them
        const zones = round.size > 1 ? sideLetters(round).map(letter => ({ zone: letter, name: `Side ${letter}` })) : [];
        zones.push({ zone: '', name: round.size > 1 ? 'Playing, any side' : 'Playing' });
        zones.push({ zone: 'out', name: 'Not playing' });

        // A row per zone, home on the left and away on the right, so each
        // row is as tall as the fuller of the two and the sides line up
        const zoneBox = (team, t, { zone, name }) => {
            const box = element('div', `zone${zone === 'out' ? ' out' : ''}${zone.length === 1 ? ' side' : ''}`, '');
            box.dataset.team = t;
            box.dataset.zone = zone;
            // The zone's name doubles as the button to put a picked-up player here
            const heading = element('button', 'zone-name', name);
            heading.type = 'button';
            heading.disabled = selected?.team !== t || zoneOf(t, selected.i) === zone || !canTake(t, zone, selected.i);
            heading.addEventListener('click', () => moveTo(t, selected.i, zone));
            const chips = element('div', 'chips', '');
            team.players.forEach((player, i) => {
                if (zoneOf(t, i) !== zone) return;
                const chip = element('button', 'chip', player);
                chip.type = 'button';
                chip.classList.toggle('selected', selected?.team === t && selected.i === i);
                chip.setAttribute('aria-pressed', String(chip.classList.contains('selected')));
                chip.title = 'Drag to move, or click then click where to put them';
                chip.addEventListener('pointerdown', event => dragChip(chip, t, i, event));
                // Enter and Space pick up from the keyboard; pointers are handled above
                chip.addEventListener('click', event => {
                    if (event.detail !== 0) return;
                    selected = selected?.team === t && selected.i === i ? null : { team: t, i };
                    render();
                });
                chips.append(chip);
            });
            if (!chips.children.length) chips.append(element('span', 'empty', zone.length === 1 ? `Up to ${round.size}` : 'Drag players here'));
            box.append(heading, chips);
            return box;
        };
        teams.replaceChildren(
            ...teamGame.teams.map(team => element('h3', '', team.name)),
            ...zones.flatMap(z => teamGame.teams.map((team, t) => zoneBox(team, t, z)))
        );
        update();
    };

    render();
    picker.append(teams, shape, draw);
    return picker;
}

// Always opens the new game dialog, which can also continue a game in progress
document.getElementById('team-game-button').addEventListener('click', showTeamDialog);

document.getElementById('fixtures-menu').addEventListener('click', () => {
    // A finished game is done with; one in progress waits for Continue
    if (teamGame && teamGameFinished()) {
        teamGame = null;
        save(TEAM_GAME_STORAGE_KEY, null);
    }
    showScreen(homeScreen);
});

// Draw asks before replacing a game in progress
document.getElementById('fixtures-new').addEventListener('click', showTeamDialog);

// ---- Checkout chart ----

// The Checkouts button shows the DOUBLE_OUT_CHECKOUTS chart, 170 first
const chartList = document.getElementById('chart-list');
const chartSearch = document.getElementById('chart-search');
const chartEmpty = document.getElementById('chart-empty');

const chartRows = Object.entries(DOUBLE_OUT_CHECKOUTS)
    .sort(([a], [b]) => b - a)
    .map(([score, route]) => {
        const item = element('li', '', '');
        const button = element('button', '', '');
        button.append(element('span', 'score', score), element('span', 'route', route.join(' ')));
        button.addEventListener('click', () => showRoutes(Number(score)));
        item.append(button);
        return { item, score, darts: route.map(dart => dart.toLowerCase()) };
    });
chartList.replaceChildren(...chartRows.map(row => row.item));

// Every word of the search has to match: a number matches the start of the
// score ("12" finds 12 and 120 to 129), anything else the start of a dart
// in the route ("d16", "t1", "bull").
function rowMatches(row, terms) {
    return terms.every(term => (/^[0-9]+$/.test(term)
        ? row.score.startsWith(term)
        : row.darts.some(dart => dart.startsWith(term))));
}

function filterChart() {
    const terms = chartSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    chartRows.forEach(row => {
        row.item.hidden = !rowMatches(row, terms);
        if (!row.item.hidden) shown++;
    });
    chartEmpty.hidden = shown > 0;
}
// Scores only: phones show the number keyboard, and anything else typed
// or pasted is dropped
chartSearch.addEventListener('input', () => {
    const digits = chartSearch.value.replace(/[^0-9]/g, '');
    if (digits !== chartSearch.value) chartSearch.value = digits;
    filterChart();
});

// Checkouts opens a dialog to pick the Table (the chart) or Learn, which
// opens another to pick the range of checkouts to practise
const checkoutsDialog = document.getElementById('checkouts');
const rangesDialog = document.getElementById('learn-ranges');
document.getElementById('checkouts-button').addEventListener('click', () => checkoutsDialog.showModal());

document.getElementById('table-button').addEventListener('click', () => {
    checkoutsDialog.close();
    chartSearch.value = '';
    filterChart();
    showScreen(chartScreen);
    window.scrollTo(0, 0);
});

document.getElementById('learn-button').addEventListener('click', () => {
    checkoutsDialog.close();
    rangesDialog.showModal();
});
// Every double-out route for `score` in exactly `darts` darts, as lists of
// labels. The darts before the double are in LABELLED_DARTS order (highest
// first) and their order doesn't count, so T20 T19 D12 and T19 T20 D12 are
// one route.
const FINISHING_DOUBLES = LABELLED_DARTS.filter(([label]) => label === 'Bull' || label[0] === 'D');

function routesIn(score, darts, from = 0) {
    if (darts === 1) {
        const last = FINISHING_DOUBLES.find(([, value]) => value === score);
        return last ? [[last[0]]] : [];
    }
    return LABELLED_DARTS.slice(from).flatMap(([label, value], i) => (value < score
        ? routesIn(score - value, darts - 1, from + i).map(rest => [label, ...rest])
        : []));
}

const routesDialog = document.getElementById('routes');
const routesTitle = document.getElementById('routes-title');
const routesUsual = document.getElementById('routes-usual');
const routesList = document.getElementById('routes-list');
const thrownText = document.getElementById('thrown-darts');
const throwUndo = document.getElementById('throw-undo');
const throwStatus = document.getElementById('throw-status');
const throwTotal = document.getElementById('throw-total');

// Checked, each row of routes that score the same shows only its first,
// plainest route (and the chart's, if it's further along)
const hideSimilar = document.getElementById('hide-similar');
hideSimilar.addEventListener('change', () => {
    routesList.classList.toggle('first-only', hideSimilar.checked);
});

// The dialog's score and the darts thrown at it so far, as labels
const attempt = { score: 0, thrown: [] };

const DART_VALUES = new Map(LABELLED_DARTS);

// Darts scoring the same, highest first with the double last, e.g.
// "60 3 50" for both T20 T1 Bull and T20 3 Bull
function routeKey(route) {
    const values = route.map(label => DART_VALUES.get(label));
    const last = values.pop();
    return [...values.sort((a, b) => b - a), last].join(' ');
}

// Groups routes that score the same with each dart, such as T20 3 Bull and
// T20 T1 Bull, the plainest beds first
function groupRoutes(routes) {
    const groups = new Map();
    routes.forEach(route => {
        const key = routeKey(route);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(route);
    });
    const plainness = route => route.reduce((sum, label) => sum + bedRank([label]), 0);
    return [...groups.values()].map(group => group.sort((a, b) => plainness(a) - plainness(b)));
}

// The darts before the double in LABELLED_DARTS order, as routesIn lists them
function inRouteOrder(route) {
    const index = label => LABELLED_DARTS.findIndex(([l]) => l === label);
    const setup = route.slice(0, -1).sort((a, b) => index(a) - index(b));
    return [...setup, route.at(-1)];
}

// Opens a dialog with every way to check out on `score`, in 1, 2 and 3 darts
function showRoutes(score) {
    attempt.score = score;
    attempt.thrown = [];
    throwPad.reset();
    showAttempt();
    routesDialog.showModal();
}

// The darts entered so far at `score`: their total, what's left and how
// many darts remain, and whether they checked out or went bust (double out)
function attemptState({ score, thrown }) {
    const total = thrown.reduce((sum, label) => sum + (DART_VALUES.get(label) ?? 0), 0);
    const left = score - total;
    const last = thrown.at(-1);
    const onDouble = FINISHING_DOUBLES.some(([label]) => label === last);
    return {
        total,
        left,
        darts: 3 - thrown.length,
        checkedOut: left === 0 && onDouble,
        bust: left < 0 || left === 1 || (left === 0 && !onDouble)
    };
}

// Shows the darts thrown and the checkouts still open with the darts left
function showAttempt() {
    const { total, left, darts, checkedOut, bust } = attemptState(attempt);
    const thrown = attempt.thrown.length;
    routesTitle.textContent = thrown && !bust ? `${attempt.score} → ${left} left` : attempt.score;
    thrownText.textContent = thrown ? attempt.thrown.join(' ') : '–';
    throwUndo.disabled = !thrown;
    const finished = checkedOut || bust || darts === 0;
    throwPad.setDisabled(finished);

    const usual = left >= 2 ? DOUBLE_OUT_CHECKOUTS[left] : null;
    routesUsual.textContent = usual ? `Chart for ${left}: ${usual.join(' ')}` : '';
    if (checkedOut) throwStatus.textContent = 'Checked out!';
    else if (bust) throwStatus.textContent = `Bust, back to ${attempt.score}`;
    else if (darts === 0) throwStatus.textContent = `No darts left, ${left} to go`;
    else if (!thrown) throwStatus.textContent = 'Tap what each dart hits';
    else throwStatus.textContent = `${left} with ${darts === 1 ? '1 dart' : `${darts} darts`} left`;
    throwStatus.className = checkedOut ? 'done' : bust ? 'bust' : '';

    if (finished) showFinished();
    else showRouteList(left, darts, usual);

    // The visit's score once all three darts are in
    throwTotal.hidden = darts > 0;
    throwTotal.textContent = `Total: ${total}`;
}

// One section per number of darts up to `maxDarts`, each with a row per
// group of routes that score the same with each dart, and the chart's route
// highlighted
function showRouteList(score, maxDarts, usual) {
    const usualText = usual ? inRouteOrder(usual).join(' ') : '';
    const counts = Array.from({ length: maxDarts }, (_, i) => i + 1);
    routesList.replaceChildren(...counts.map(darts => {
        // Biggest double first (Bull, D20, D19 ...), routesIn's order otherwise
        const doubleRank = route => FINISHING_DOUBLES.findIndex(([label]) => label === route.at(-1));
        const groups = groupRoutes(routesIn(score, darts).sort((x, y) => doubleRank(x) - doubleRank(y)));
        const section = element('section', '', '');
        const name = darts === 1 ? '1 dart' : `${darts} darts`;
        const count = groups.length === 1 ? '1 way' : `${groups.length || 'No'} ways`;
        section.append(element('h3', '', `${name} · ${count}`));
        if (groups.length) {
            const list = element('ul', '', '');
            list.append(...groups.map(group => {
                const row = element('li', '', '');
                row.append(...group.map(route => {
                    const text = route.join(' ');
                    return element('span', text === usualText ? 'route usual' : 'route', text);
                }));
                return row;
            }));
            section.append(list);
        }
        return section;
    }));
    routesList.scrollTop = 0;
}

// Sets up a .dart-pad section: a Single, Double or Treble toggle, and keys
// for 1 to 20, which take the multiplier picked above them, and 25, Bull and
// Miss, which are the same whatever is picked. Each key calls onDart with
// the dart's label, and the toggle goes back to Single, as most darts are.
const DART_PREFIXES = { 1: '', 2: 'D', 3: 'T' };

function dartPad(section, onDart) {
    const multiplierButtons = [...section.querySelectorAll('[data-multiplier]')];
    const keys = section.querySelector('.dart-keys');
    let multiplier = 1;

    function setMultiplier(value) {
        multiplier = value;
        multiplierButtons.forEach(button => {
            button.setAttribute('aria-pressed', String(Number(button.dataset.multiplier) === value));
        });
    }
    multiplierButtons.forEach(button => {
        button.addEventListener('click', () => setMultiplier(Number(button.dataset.multiplier)));
    });

    const key = (text, className, label) => {
        const button = element('button', className, text);
        button.type = 'button';
        button.addEventListener('click', () => {
            const dart = label();
            setMultiplier(1);
            onDart(dart);
        });
        return button;
    };
    keys.append(
        ...Array.from({ length: 20 }, (_, i) => key(i + 1, '', () => `${DART_PREFIXES[multiplier]}${i + 1}`)),
        ...['25', 'Bull', 'Miss'].map(label => key(label, 'wide', () => label))
    );

    return {
        reset: () => setMultiplier(1),
        setDisabled: disabled => keys.querySelectorAll('button').forEach(button => { button.disabled = disabled; })
    };
}

const throwPad = dartPad(document.getElementById('throw'), label => {
    attempt.thrown.push(label);
    showAttempt();
});

// Takes the route list's place once the attempt is finished, with a button
// for another go at the same score
function showFinished() {
    const again = element('button', '', 'Again');
    again.type = 'button';
    again.id = 'throw-again';
    again.addEventListener('click', () => {
        attempt.thrown = [];
        throwPad.reset();
        showAttempt();
    });
    routesList.replaceChildren(again);
    routesList.scrollTop = 0;
}

throwUndo.addEventListener('click', () => {
    attempt.thrown.pop();
    showAttempt();
});

document.getElementById('chart-back').addEventListener('click', () => showScreen(homeScreen));

// ---- Learn checkouts ----

// The ranges offered under Learn, lowest and highest score of each
const LEARN_RANGES = [[41, 50]];

const learnTitle = document.getElementById('learn-title');
const learnScores = document.getElementById('learn-scores');
const learnTarget = document.getElementById('learn-target');
const learnDisplay = document.getElementById('learn-display');
const learnStatus = document.getElementById('learn-status');
const learnNext = document.getElementById('learn-next');
const learnDarts = document.getElementById('learn-darts');
const learnUndo = document.getElementById('learn-undo');

const learnKeys = document.getElementById('learn-keys');

// The checkout being practised, what each dart thrown at it scored, the
// scores in the range picked and the number being typed
const practice = { score: 0, thrown: [], scores: [], entry: '' };

document.getElementById('ranges').append(...LEARN_RANGES.map(([low, high]) => {
    const button = element('button', '', `${low}–${high}`);
    button.type = 'button';
    button.addEventListener('click', () => {
        rangesDialog.close();
        startLearning(low, high);
    });
    return button;
}));

// Opens the Learn screen on the range's first checkout, with a button
// for each score in it to pick the next one
function startLearning(low, high) {
    practice.scores = Array.from({ length: high - low + 1 }, (_, i) => low + i);
    learnTitle.textContent = `${low}–${high}`;
    learnScores.replaceChildren(...practice.scores.map(score => {
        const button = element('button', '', score);
        button.type = 'button';
        button.addEventListener('click', () => practise(score));
        return button;
    }));
    practise(low);
    showScreen(learnScreen);
    window.scrollTo(0, 0);
}

// The next score in the range, back to the first after the last
function nextScore() {
    const { scores } = practice;
    return scores[(scores.indexOf(practice.score) + 1) % scores.length];
}

function practise(score) {
    practice.score = score;
    practice.thrown = [];
    practice.entry = '';
    learnScores.querySelectorAll('button').forEach(button => {
        button.setAttribute('aria-pressed', String(Number(button.textContent) === score));
    });
    showPractice();
}

// What's left after the darts entered, and whether they checked out,
// finishing on a score a double can make, or went bust
function practiceState() {
    const left = practice.score - practice.thrown.reduce((sum, score) => sum + score, 0);
    const onDouble = DOUBLE_SCORES.includes(practice.thrown.at(-1));
    return {
        left,
        darts: 3 - practice.thrown.length,
        checkedOut: left === 0 && onDouble,
        bust: left < 0 || left === 1 || (left === 0 && !onDouble)
    };
}

// The big number at the top counts down from the checkout as each dart's
// score is entered, and the pad's display shows the score being typed. Once
// the checkout is hit, bust or out of darts, it says so, with buttons for
// another go or the next.
function showPractice() {
    const { left, darts, checkedOut, bust } = practiceState();
    const thrown = practice.thrown.length;
    const { entry } = practice;
    learnTarget.textContent = left;
    learnTarget.className = checkedOut ? 'done' : bust ? 'bust' : '';
    learnDisplay.textContent = entry;
    learnDisplay.className = entry && !DART_SCORES.includes(Number(entry)) ? 'invalid' : '';
    learnDarts.textContent = thrown ? practice.thrown.join(' ') : '–';
    learnUndo.disabled = !thrown;

    const finished = checkedOut || bust || darts === 0;
    learnKeys.hidden = finished;
    learnDisplay.hidden = finished;
    learnNext.hidden = !finished;
    if (checkedOut) learnStatus.textContent = 'Checked out!';
    else if (bust) learnStatus.textContent = `Bust, back to ${practice.score}`;
    else if (darts === 0) learnStatus.textContent = `No darts left, ${left} to go`;
    else learnStatus.textContent = '';
    learnStatus.className = checkedOut ? 'done' : bust ? 'bust' : '';
}

// Each entry is one dart's score, so at most two digits
function learnReady() {
    const { checkedOut, bust, darts } = practiceState();
    return !learnScreen.hidden && !checkedOut && !bust && darts > 0;
}

function learnDigit(digit) {
    if (!learnReady() || practice.entry.length >= 2) return;
    practice.entry = practice.entry === '0' ? digit : practice.entry + digit;
    showPractice();
}

function learnDelete() {
    if (!learnReady()) return;
    practice.entry = practice.entry.slice(0, -1);
    showPractice();
}

function learnEnter() {
    const score = Number(practice.entry);
    if (!learnReady() || practice.entry === '' || !DART_SCORES.includes(score)) return;
    practice.thrown.push(score);
    practice.entry = '';
    showPractice();
}

learnKeys.querySelectorAll('[data-digit]').forEach(button => {
    onPress(button, () => learnDigit(button.dataset.digit));
});
onPress(document.getElementById('learn-delete'), learnDelete);
onPress(document.getElementById('learn-enter'), learnEnter);

document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || learnScreen.hidden) return;
    if (/^[0-9]$/.test(event.key)) learnDigit(event.key);
    else if (event.key === 'Backspace') learnDelete();
    else if (event.key === 'Enter') learnEnter();
    else return;
    event.preventDefault();
});

learnUndo.addEventListener('click', () => {
    practice.thrown.pop();
    practice.entry = '';
    showPractice();
});
document.getElementById('learn-again').addEventListener('click', () => practise(practice.score));
document.getElementById('learn-next-score').addEventListener('click', () => practise(nextScore()));
document.getElementById('learn-back').addEventListener('click', () => showScreen(homeScreen));

// Matches the canvas to the size it is shown at, so it fills the full width
// and stays sharp on high-DPI screens. Drawing and scoreAt both work in CSS
// pixels, and the transform maps them onto the device pixels.
function resizeCanvas() {
    const ratio = window.devicePixelRatio || 1;
    canvasWidth = canvas.clientWidth;
    canvasHeight = canvas.clientHeight;
    canvas.width = Math.round(canvasWidth * ratio);
    canvas.height = Math.round(canvasHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    dartboard.x = canvasWidth / 2;
    dartboard.y = canvasHeight / 2;
    dartboard.scale = (Math.min(canvasWidth, canvasHeight) * BOARD_FILL) / 2 / dartboard.boardEdge;

    drawDartboard();
}

new ResizeObserver(resizeCanvas).observe(canvas);
