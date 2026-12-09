let grain;

function randomFor(text) {
  let seed = 2166136261;
  for (const character of text) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paperGrain() {
  if (grain) return grain;
  grain = document.createElement("canvas"); grain.width = grain.height = 96;
  const ctx = grain.getContext("2d"), pixels = ctx.createImageData(96, 96), random = randomFor("paper-fibres");
  for (let i = 0; i < pixels.data.length; i += 4) {
    const light = random() > .5;
    pixels.data[i] = light ? 255 : 92;
    pixels.data[i + 1] = light ? 255 : 85;
    pixels.data[i + 2] = light ? 255 : 69;
    pixels.data[i + 3] = Math.round(random() * 16);
  }
  ctx.putImageData(pixels, 0, 0);
  return grain;
}

// Very light craft stock, seeded per sheet: pale and dark fibres laid through the sheet, then a scatter of flecks.
function craft(ctx, random) {
  for (let i = 0; i < 330; i++) {
    const x = random() * 420, y = random() * 595, a = random() * 7, fibre = i < 250, r = fibre ? 3 + random() * 9 : .35 + random() * .8;
    ctx.strokeStyle = ctx.fillStyle = fibre ? (i % 3 ? "#6e5a3c1c" : "#fffdf5a8") : "#5c4a3050";
    ctx.lineWidth = .3 + random() * .5;
    ctx.beginPath();
    if (fibre) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a + .5) * r, y + Math.sin(a + .5) * r, x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2);
      ctx.stroke();
    } else { ctx.ellipse(x, y, r, r * (.4 + random() * .6), a, 0, 7); ctx.fill(); }
  }
}

// The diagram is inked onto the sheet's own stock: its pale ground lifts to white, then multiplies into the paper.
function inked(ctx, image) {
  const plate = document.createElement("canvas"), p = plate.getContext("2d");
  plate.width = 893; plate.height = 766;
  p.drawImage(image, 0, 0, 893, 766);
  try {
    const [r, g, b] = p.getImageData(2, 2, 1, 1).data;
    p.globalCompositeOperation = "color-dodge"; p.fillStyle = `rgb(${255 - r},${255 - g},${255 - b})`; p.fillRect(0, 0, 893, 766);
    ctx.globalCompositeOperation = "multiply";
  } catch {}
  ctx.drawImage(plate, 24, 174, 372, 319);
  ctx.globalCompositeOperation = "source-over";
}

function wrap(ctx, text, width) {
  const result = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (line && ctx.measureText(next).width > width) { result.push(line); line = word; }
    else line = next;
  }
  if (line) result.push(line);
  return result;
}

function rule(ctx, y) {
  ctx.strokeStyle = "#737b6855"; ctx.lineWidth = .6;
  ctx.beginPath(); ctx.moveTo(28, y); ctx.lineTo(392, y); ctx.stroke();
}

function underline(ctx, x, y, width, random, pencil) {
  ctx.save(); ctx.strokeStyle = pencil + "b0"; ctx.lineWidth = .9;
  ctx.beginPath(); ctx.moveTo(x, y + random());
  ctx.bezierCurveTo(x + width * .3, y - 2, x + width * .65, y + 2, x + width, y - random());
  ctx.stroke(); ctx.restore();
}

function marks(ctx, random, pencil) {
  ctx.save(); ctx.strokeStyle = pencil + "a0"; ctx.lineWidth = .8;
  ctx.beginPath(); ctx.ellipse(87, 32, 65 + random() * 5, 13, -.045, .15, Math.PI * 2.05); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(399, 97);
  ctx.bezierCurveTo(411, 119, 400, 143, 401, 157);
  ctx.lineTo(395, 149); ctx.moveTo(401, 157); ctx.lineTo(407, 150); ctx.stroke();
  const y = 304 + random() * 45;
  ctx.beginPath(); ctx.moveTo(11, y);
  ctx.bezierCurveTo(24, y - 15, 22, y + 20, 13, y + 22);
  ctx.bezierCurveTo(8, y + 12, 25, y + 18, 20, y + 35); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(399, 498); ctx.lineTo(403, 503); ctx.lineTo(410, 489); ctx.stroke();
  ctx.restore();
}

function coverPrint(ctx, note, index, fonts, cover, random) {
  ctx.font = `9px ${fonts.technical}`;
  ctx.fillText(`RESEARCH NOTE ${String(index + 1).padStart(2, "0")}`, 28, 28);
  ctx.textAlign = "right"; ctx.fillText("01 / COVER", 392, 28); ctx.textAlign = "left";
  rule(ctx, 50);
  let size = 29;
  ctx.font = `400 ${size}px ${fonts.display}`;
  while (wrap(ctx, note.title, 364).length > 5 && size > 23) ctx.font = `400 ${--size}px ${fonts.display}`;
  const title = wrap(ctx, note.title, 364), lineHeight = size * 1.08;
  title.forEach((line, i) => ctx.fillText(line, 28, 68 + i * lineHeight));
  const lastWidth = ctx.measureText(title[title.length - 1]).width;
  underline(ctx, 28 + lastWidth * .2, 68 + title.length * lineHeight, lastWidth * .68, random, note.environment.palette.pencil);
  const artTop = Math.max(180, 68 + title.length * lineHeight + 26);
  const scale = Math.min(352 / cover.naturalWidth, (443 - artTop) / cover.naturalHeight);
  const width = cover.naturalWidth * scale, height = cover.naturalHeight * scale;
  const x = (420 - width) / 2, y = artTop + (443 - artTop - height) / 2;
  ctx.fillStyle = "#333b2a15"; ctx.fillRect(x + 2, y + 3, width, height);
  ctx.drawImage(cover, x, y, width, height);
  ctx.strokeStyle = "#ffffffaa"; ctx.lineWidth = 2; ctx.strokeRect(x - 1, y - 1, width + 2, height + 2);
  ctx.fillStyle = "#30362e"; ctx.font = `8px ${fonts.technical}`;
  ctx.fillText("ORIGINAL ESSAY ILLUSTRATION", 28, 456);
  rule(ctx, 476);
  ctx.font = `12px ${fonts.body}`;
  const abstract = wrap(ctx, note.description, 364);
  abstract.slice(0, 3).forEach((line, i) => {
    if (i === 2 && abstract.length > 3) {
      while (ctx.measureText(line + "…").width > 364) line = line.slice(0, -1);
      line += "…";
    }
    ctx.fillText(line, 28, 489 + i * 17);
  });
  marks(ctx, random, note.environment.palette.pencil);
}

function diagramPrint(ctx, note, fonts, diagram) {
  ctx.font = `9px ${fonts.technical}`;
  ctx.fillText("CONCEPTUAL STUDY", 28, 28);
  ctx.textAlign = "right"; ctx.fillText("02 / DIAGRAM", 392, 28); ctx.textAlign = "left";
  rule(ctx, 50);
  let size = 47;
  ctx.font = `${fonts.headingWeight} ${size}px ${fonts.body}`;
  while (note.environment.diagramTitle.some(line => ctx.measureText(line).width > 364) && size > 24) {
    ctx.font = `${fonts.headingWeight} ${--size}px ${fonts.body}`;
  }
  note.environment.diagramTitle.forEach((line, i) => ctx.fillText(line, 28, 65 + i * size * .98));
  inked(ctx, diagram);
  ctx.textAlign = "left"; ctx.font = `10px ${fonts.body}`;
  wrap(ctx, note.environment.diagramCaption, 364).forEach((line, i) => ctx.fillText(line, 28, 508 + i * 14));
}

function notesPrint(ctx, note, fonts, random) {
  ctx.font = `9px ${fonts.technical}`;
  ctx.fillText("SOURCE MATERIAL", 28, 28);
  ctx.textAlign = "right"; ctx.fillText("03 / NOTES", 392, 28); ctx.textAlign = "left";
  rule(ctx, 50);
  ctx.font = `400 43px ${fonts.display}`;
  ctx.fillText("An idea,", 28, 68); ctx.fillText("in its own words.", 28, 111);
  ctx.font = `10px ${fonts.technical}`;
  ctx.fillText(`PASSAGE ${String(note.passage.no).padStart(2, "0")} / ${note.passage.words} WORDS`, 28, 177);
  ctx.font = `12px ${fonts.body}`;
  const section = wrap(ctx, note.passage.sectionTitle, 364);
  section.forEach((line, i) => ctx.fillText(line, 28, 199 + i * 16));
  const top = 223 + section.length * 16;
  let size = 17;
  ctx.font = `400 ${size}px ${fonts.reading}`;
  while (wrap(ctx, note.passage.text, 360).length * size * 1.35 > 538 - top && size > 13) ctx.font = `400 ${--size}px ${fonts.reading}`;
  const text = wrap(ctx, note.passage.text, 360);
  let marked = false;
  text.forEach((line, i) => {
    const y = top + i * size * 1.35;
    ctx.fillText(line, 28, y);
    if (!marked) {
      const term = note.terms.find(item => line.toLowerCase().includes(item.term));
      if (term) {
        const at = line.toLowerCase().indexOf(term.term);
        underline(ctx, 28 + ctx.measureText(line.slice(0, at)).width, y + size * 1.1, ctx.measureText(line.slice(at, at + term.term.length)).width, random, note.environment.palette.pencil);
        marked = true;
      }
    }
  });
  ctx.save(); ctx.strokeStyle = note.environment.palette.pencil + "80"; ctx.lineWidth = .7;
  ctx.beginPath(); ctx.moveTo(17, top - 4); ctx.bezierCurveTo(11, top + 80, 23, top + 160, 15, top + text.length * size * 1.35); ctx.stroke();
  ctx.restore();
}

export function createPrint(note, index, kind, fonts, assets) {
  const canvas = document.createElement("canvas");
  canvas.width = 1008; canvas.height = 1426;
  const ctx = canvas.getContext("2d");
  ctx.scale(2.4, 2.4);
  const paperColor = note.environment.palette[kind + "Paper"];
  ctx.fillStyle = paperColor; ctx.fillRect(0, 0, 420, 595);
  craft(ctx, randomFor(note.slug + kind + "stock"));
  ctx.fillStyle = ctx.createPattern(paperGrain(), "repeat"); ctx.fillRect(0, 0, 420, 595);
  ctx.textBaseline = "top"; ctx.fillStyle = "#30362e";
  const random = randomFor(note.slug + kind);
  if (kind === "cover") coverPrint(ctx, note, index, fonts, assets.cover, random);
  else if (kind === "diagram") diagramPrint(ctx, note, fonts, assets.diagram);
  else if (kind === "notes") notesPrint(ctx, note, fonts, random);
  else throw new Error(`Unknown paper print: ${kind}`);
  rule(ctx, 552);
  ctx.fillStyle = "#30362e"; ctx.font = `9px ${fonts.technical}`;
  ctx.fillText("Suff Syed", 28, 565);
  ctx.textAlign = "right";
  ctx.fillText(kind === "notes" ? "Unabridged source passage" : kind === "diagram" ? "A conceptual reading / future(memo)" : `${note.minutes} min read`, 392, 565);
  return {canvas, paperColor};
}
