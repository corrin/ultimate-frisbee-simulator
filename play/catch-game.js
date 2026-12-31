import { select, timer } from "d3";

const $ = (name) => document.getElementById("catch" + name);

// The local film is an example of the grip. Its annotation records
// completion. The drill stops at first possible contact on a different pass.
export function gameCatches(pause) {
  const source = $("Footage");
  if (!source) return;
  const { rate, films } = JSON.parse(source.textContent);
  const overlay = select($("Marks"));
  const title = {
    middle: "Dropping clap", high: "Overhead rim", low: "Low reach",
    left: "Contested stretch", right: "Wide grab", wide: "Layout",
  };
  document.getElementById("catchesPanel").classList.add("hasFilm");
  $("Study").hidden = false;
  for (const film of films) $("Example").add(new Option(film.title, film.clip));

  let film, row, frame, clock;
  function stop() {
    clock?.stop();
    clock = undefined;
    $("ClipPlay").textContent = "Play clip";
  }

  function draw(i) {
    frame = i;
    $("Frame").value = i;
    $("Offset").textContent = i ? (i > 0 ? "+" : "−") + Math.abs(i) +
      (Math.abs(i) === 1 ? " frame" : " frames") : "Completion label";
    $("Image").src = "data:image/jpeg;base64," + film.frames[i];
    $("Image").alt = film.title + " · " + film.shirt + " shirt · " + $("Offset").textContent;
    overlay.selectAll("*").remove();
    const marks = film.marks[i];
    $("Key").hidden = !marks || !$("Mark").checked;
    $("Apparent").textContent = !marks ? (film.marks[0] ? "Select Earlier or Label to inspect the wrists." :
      "No reliable wrist measurement.") :
      (film.title === "Contested overhead" && i < 0 ? "Crop-sensitive estimate. The earlier wrist reading fails review." :
        "Apparent wrist gap " + marks.gap[0].toFixed(1) + "–" + marks.gap[1].toFixed(1) +
        " cm at disc scale. Depth unknown.");
    if ($("Key").hidden) return;
    for (const [model, path, color] of [
      ["manual", "M-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0", "#ffcf68"],
      ["rtmw", "M-4 0h8M0 -4v8", "#50ffdd"],
      ["vitpose", "M-3 -3l6 6M3 -3l-6 6", "#f7a5ea"],
    ]) {
      for (const [x, y] of marks[model]) {
        const g = overlay.append("g").attr("transform", "translate(" + x + "," + y + ")");
        for (const [stroke, width] of [["#122029", 2.75], [color, 1.5]])
          g.append("path").attr("d", path).attr("fill", "none").attr("stroke", stroke).attr("stroke-width", width);
      }
    }
  }
  function choose(next) {
    stop();
    film = next;
    $("Example").value = film.clip;
    $("Caption").textContent = film.clip.slice(-7).replace("_", " ") + " · " + film.shirt + " shirt. " + film.note;
    $("Mark").disabled = !film.marks[0];
    draw(0);
  }
  function seek(i) {
    stop();
    pause();
    $("Together").checked = false;
    draw(i);
  }
  function matchTick() {
    if (!$("Together").checked || !row?.warning) return;
    stop();
    const i = Math.max(-8, Math.min(0, Math.round((+$("Scrub").value - row.tick) * rate / row.hz)));
    if (frame !== i) draw(i);
  }
  $("Example").onchange = () => {
    pause();
    choose(films.find((f) => f.clip === $("Example").value));
    matchTick();
  };
  $("Mark").onchange = () => draw(frame);
  $("Together").onchange = matchTick;
  $("Before").onclick = () => seek(film.before);
  $("At").onclick = () => seek(0);
  $("Frame").oninput = () => seek(+$("Frame").value);
  $("ClipPlay").onclick = () => {
    if (clock) return stop();
    seek(-8);
    $("ClipPlay").textContent = "Pause";
    clock = timer((ms) => {
      const i = Math.min(4, -8 + Math.floor(ms * rate / 8000));
      if (i !== frame) draw(i);
      if (i === 4) stop();
    });
  };

  return {
    stop, matchTick,
    select(r) {
      row = r;
      $("Together").disabled = !r.warning;
      $("Align").textContent = r.warning ?
        "Follow aligns the completion label with the first overlap for comparison only. The film may repeat frames." :
        "The simulated pass misses. Use Play clip to inspect the separate layout.";
      choose(films.find((f) => f.title === title[r.name]));
    },
  };
}
