"""Build the offline progress board from the campaign checklist."""
import json
import re
from pathlib import Path
from urllib.parse import unquote

root = Path(__file__).parent


def read_plan(text):
    cards = []
    for line in text.splitlines():
        if line.startswith("## "):
            group = line[3:]
        if not line.startswith("| ["):
            continue
        mark, key, name, task, check, result = map(str.strip, line.strip("|").split("|"))
        if key != f"{len(cards)+1:02}" or mark not in ("[ ]", "[x]"):
            raise ValueError(f"Check milestone number or checkbox at {key}")
        done = mark == "[x]"
        link = ""
        if done:
            match = re.fullmatch(r"\[[^]]+\]\(([^)]+)\)", result)
            if not match:
                raise ValueError(f"{key} needs a Markdown link to a result in the repo")
            link = match[1]
            path = (root / unquote(link.split("#")[0])).resolve()
            if not path.is_relative_to(root.resolve()) or not path.is_file():
                raise ValueError(f"{key} missing result: {link}")
        cards.append(dict(group=group, key=key, name=name, task=task,
                          check=check, done=done, link=link))
    if len(cards) != 30:
        raise ValueError("Expected milestones 01 through 30")
    priority = re.search(r"^\*\*Build order\*\* (.+)$", text, re.M)
    if priority:
        by_key = {c["key"]: c for c in cards}
        for key in priority[1].split():
            if not by_key[key]["done"]:
                by_key[key]["next"] = True
                break
    return cards


page = r'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ultimate · Campaign progress</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:32px 5%;max-width:1320px;background:#091421;color:#edf6fb;font:16px/1.5 "Segoe UI",sans-serif}
a,strong,h3{color:#99eccb}header,section{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
strong,h3{font:700 13px Consolas,monospace;letter-spacing:1px}h1{font-size:clamp(28px,4vw,43px);line-height:1.1;margin:24px 0 10px}
p{color:#c6d5e0;margin:6px 0 16px}progress{width:100%;accent-color:#74e4bd;height:14px}
main{display:grid;grid-template-columns:3fr 2fr;gap:32px;align-items:start}
h2{font-size:18px;margin:24px 0 8px}button{color:inherit;cursor:pointer;border:1px solid #375368;background:#102133;border-radius:8px;padding:11px;text-align:left;font:600 15px "Segoe UI",sans-serif}
#map button{width:100%;display:flex;align-items:center;gap:14px;margin-bottom:5px}
span{font:15px Consolas,monospace;color:#adcade}small{margin-left:auto;color:#adcade}
button.next,#copy{background:#99eccb;color:#10372f}button.next *{color:inherit}
button.done,button.done *{color:#99eccb}button:hover,button[aria-pressed=true]{outline:2px solid white}
aside{background:#102133;border:1px solid #28445a;border-radius:13px;padding:22px;position:sticky;top:12px;margin-top:24px}
aside h2{font-size:24px;margin-top:5px}h3{margin:18px 0 0}textarea{width:100%;height:160px}
@media(max-width:800px){main{display:flex;flex-direction:column-reverse;gap:0}aside{position:static}#map,aside{width:100%}}
</style>
<header><strong>ULTIMATE / ENGINE CAMPAIGN</strong><a href="MILESTONES.md">Master plan</a></header>
<h1>Can we reconstruct a recorded play?</h1>
<p><a href="Play.html">Run the passing lane</a> · <a href="Cuts.html">Replay 39 cuts</a> · <a href="reports/lane.md">Iteration results</a> · <a href="CUTS.md">Recording splits</a> · <a href="reports/motor.md">Movement benchmark</a></p>
<p>Infer a few decisions. Simulate the movement. Compare with the recording. Each completed session links to its result. The count tracks delivered work. Check each finding for limits on real-world use.</p>
<section><b id="count"></b><a id="next"></a></section>
<progress max="30" aria-label="Completed milestones"></progress>
<main><div id="map"></div><aside aria-live="polite">
<strong id="key"></strong><h2 id="name"></h2><h3>ONE SESSION</h3><p id="task"></p>
<h3>CHECK BEFORE TICKING</h3><p id="check"></p><a id="result">Open result</a>
<button id="copy">Copy next brief</button><textarea aria-label="Session brief" hidden readonly></textarea>
</aside></main>
<script>
const cards=/*CARDS*/, $=id=>document.getElementById(id),next=cards.find(c=>c.next)||cards.find(c=>!c.done);
const count=cards.filter(c=>c.done).length, box=document.querySelector('textarea');
$('count').textContent=count+' / '+cards.length+' complete';
document.querySelector('progress').value=count;
$('next').textContent=next?'Next · '+next.key+' '+next.name:'Campaign complete · Review results';
$('next').href=next?'#'+next.key:'MILESTONES.md';
let group;
for(const c of cards){
 if(c.group!==group){
  group=c.group;
  const h=document.createElement('h2'), rows=cards.filter(d=>d.group===group);
  h.textContent=group+' · '+rows.filter(d=>d.done).length+'/'+rows.length;
  $('map').append(h)
 }
 const b=document.createElement('button'),label=document.createElement('span'),state=document.createElement('small');
 b.dataset.id=c.key;b.className=c.done?'done':c===next?'next':'';
 label.textContent=c.key;state.textContent=c.done?'✓ Done':c===next?'Next':'Planned';
 b.append(label,c.name,state);b.onclick=()=>{location.hash=c.key;show(c,true)};
 $('map').append(b)
}
function show(c,scroll=false){
 $('key').textContent=c.key+' / '+(c.done?'COMPLETE':c===next?'NEXT':'PLANNED');
 for(const k of ['name','task','check'])$(k).textContent=c[k];
 $('result').hidden=!c.done;$('result').href=c.link;
 $('copy').hidden=c!==next;$('copy').textContent='Copy next brief';box.hidden=true;
 box.value='Work only on milestone '+c.key+' ('+c.name+') in MILESTONES.md. '+c.task+' '+c.check+
 ' Read RECONSTRUCTION.md and follow the progress rules in the master plan. Record the result and its limits, tick only if earned, rebuild the board with python milestones.py and stop.';
 document.querySelectorAll('#map button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.id===c.key));
 if(scroll&&innerWidth<=800)document.querySelector('aside').scrollIntoView()
}
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(box.value);$('copy').textContent='Copied'}
 catch{box.hidden=false;box.select();$('copy').textContent='Select and copy the text below'}
};
onhashchange=()=>show(cards.find(c=>c.key===location.hash.slice(1))||next||cards.at(-1));onhashchange()
</script></html>'''


def render(text):
    data = json.dumps(read_plan(text), ensure_ascii=False).replace("<", r"\u003c")
    return page.replace("/*CARDS*/", data)


if __name__ == "__main__":
    board = render((root / "MILESTONES.md").read_text(encoding="utf8"))
    (root / "Milestones.html").write_text(board, encoding="utf8")
