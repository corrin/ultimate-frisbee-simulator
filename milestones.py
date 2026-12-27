"""Build the offline session picker from the Markdown graph and tables."""
import json
import re
from pathlib import Path

root = Path(__file__).parent
text = (root / "MILESTONES.md").read_text(encoding="utf8")
cards = {}
for group in text.split("\n## ")[1:]:
    title = group.splitlines()[0]
    for row in group.splitlines():
        if re.match(r"^\| [A-Z]\d+ ", row):
            key, name, build, check = (col.strip() for col in row.split("|")[1:-1])
            if key in cards:
                raise ValueError(key)
            cards[key] = dict(group=title, name=name, build=build, check=check, needs=[])

graph = text.split("```mermaid")[1].split("```")[0]
for source, dest in re.findall(r'^ +([A-Z]\d+)\[.*? --> ([A-Z]\d+)', graph, re.M):
    cards[dest]["needs"].append(source)
for key, label in re.findall(r'([A-Z]\d+)\["[A-Z]\d+ · ([^"]+)"\]', graph):
    assert cards[key]["name"] == label
combinations = [card for card in cards.values() if card["needs"]]
assert len(cards) == 24 and len(combinations) == 6
assert all(len(card["needs"]) == 3 for card in combinations)
assert sorted(k for card in combinations for k in card["needs"]) == sorted(
    k for k, card in cards.items() if not card["needs"]
)
page = r'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ultimate · Pick a session</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:32px 4%;max-width:1480px;background:#091421;color:#edf6fb;font:16px/1.45 "Segoe UI",sans-serif}
a{color:#99eccb}header,.lane,main{display:flex;align-items:center;gap:14px}header{justify-content:space-between;flex-wrap:wrap}
strong,.id,h3{font:700 13px Consolas,monospace;letter-spacing:1px;color:#99eccb}h1{font-size:clamp(28px,4vw,43px);letter-spacing:-1px;margin:16px 0 4px}
p{margin:6px 0 16px;color:#bdd0dd}main{align-items:start;gap:26px;margin-top:20px}
#map{flex:1;min-width:0}h2{font-size:16px;margin:14px 0 6px}h3{margin:18px 0 3px}
.lane{gap:0}.inputs{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;width:69%}
button{cursor:pointer;color:#effbfc;background:#103233;border:1px solid #2d645d;border-radius:8px;padding:10px 12px;text-align:left;font:600 14px "Segoe UI",sans-serif}
.lane button{min-height:75px}.id{display:block;margin-bottom:4px}.out{width:25%;background:#192f50;border-color:#39587b}.out .id{color:#b2ccff}
button:hover,button[aria-pressed=true]{border-color:#fff;box-shadow:0 0 0 1px #fff}button.linked{border-style:dashed;border-color:#b3d4de}
.arrow{text-align:center;width:6%;color:#aac5e0;font-size:22px}
aside{flex:0 0 31%;background:#102133;border:1px solid #28445a;border-radius:13px;padding:23px;position:sticky;top:16px;margin-top:15px}
aside h2{font-size:24px;margin-top:5px}aside p{color:#e3eef4;font-size:15px}
#copy{background:#99eccb;color:#10372f;text-align:center;width:100%}
textarea{margin-top:12px;width:100%;height:150px}#links button{margin:4px;padding:6px 10px}
footer{margin-top:25px;font-size:14px;color:#aec1d0}
@media(max-width:1000px){main{display:block}aside{position:static}.lane button{padding:8px;font-size:13px}.inputs{gap:4px}}
@media(max-width:550px){.lane{flex-wrap:wrap}.inputs{width:100%}.out{width:86%}.arrow{width:14%;transform:rotate(90deg)}.lane .out{min-height:0;margin-top:6px}.out .id{display:inline;margin-right:8px}}
</style>
<header><strong>ULTIMATE &nbsp; / &nbsp; RESEARCH SESSIONS</strong><a href="https://github.com/corrin/ultimate-frisbee-simulator/blob/main/DIRECTION.md">Research direction ↗</a></header>
<h1>What would you like to try?</h1>
<p>Choose any green card to start. Each blue card combines the three experiments in its row. Dashed outlines show related work.</p>
<main><div id="map"></div><aside id="detail" aria-live="polite">
<strong id="key"></strong><h2 id="name"></h2><h3>BUILD</h3><p id="build"></p><h3>STOP WHEN</h3><p id="check"></p>
<h3 id="connection"></h3><div id="links"></div><p id="note"></p><button id="copy">Copy session brief</button><textarea aria-label="Session brief" hidden readonly></textarea>
</aside></main>
<footer>Replay milestone · All sessions proposed · <a href="https://github.com/corrin/ultimate-frisbee-simulator/blob/main/MILESTONES.md">View the complete menu on GitHub</a></footer>
<script>
const cards=/*CARDS*/, $=id=>document.getElementById(id), entries=Object.entries(cards);
function button(key,kind){
 const b=document.createElement('button');b.className=kind;b.dataset.id=key;
 const label=document.createElement('span');label.className='id';label.textContent=key;
 b.append(label,cards[key].name);b.onclick=()=>{location.hash=key;show(key,true)};return b
}
for(const [id,c] of entries.filter(([,c])=>c.needs.length)){
 const h=document.createElement('h2');h.textContent=c.group;
 const lane=document.createElement('div'),group=document.createElement('div'),arrow=document.createElement('span');
 lane.className='lane';group.className='inputs';arrow.className='arrow';arrow.textContent='→';
 c.needs.forEach(k=>group.append(button(k,'single')));
 lane.append(group,arrow,button(id,'out'));$('map').append(h,lane)
}
function show(id,scroll=false){
 if(!Object.hasOwn(cards,id))id='B1';
 const c=cards[id],combo=c.needs.length>0;
 const related=combo?c.needs:entries.filter(([,d])=>d.needs.includes(id)).map(([k])=>k);
 $('key').textContent=id+'   /   '+(combo?'COMBINATION':'START ANYTIME');
 for(const key of ['name','build','check'])$(key).textContent=c[key];
 $('connection').textContent=combo?'USES RESULTS FROM':'CAN FEED INTO';
 $('links').replaceChildren(...related.map(k=>button(k,cards[k].needs.length?'outlink':'single')));
 document.querySelectorAll('#map button').forEach(b=>{
   b.setAttribute('aria-pressed',b.dataset.id===id);b.classList.toggle('linked',related.includes(b.dataset.id))
 });
 $('note').textContent=combo?'Check the three inputs exist before starting.':'No other session required.';
 const box=document.querySelector('textarea');box.hidden=true;
 box.value='In corrin/ultimate-frisbee-simulator, work only on '+id+' ('+c.name+') from MILESTONES.md. '+
 (combo?'Use results from '+related.join(', ')+'. If any are missing, identify the gap before expanding scope. ':'')+
 c.build+' '+c.check+' Reuse existing tools where possible. Leave a runnable example, a repeatable check, the result and its limits. Then park it.';
 $('copy').textContent='Copy session brief';
 if(scroll&&innerWidth<=1000)$('detail').scrollIntoView({block:'start'})
}
$('copy').onclick=async()=>{
 const box=document.querySelector('textarea');
 try{await navigator.clipboard.writeText(box.value);$('copy').textContent='Copied'}
 catch{box.hidden=false;box.select();$('copy').textContent='Select and copy the text below'}
};
onhashchange=()=>show(location.hash.slice(1));show(location.hash.slice(1))
</script></html>'''
(root / "Milestones.html").write_text(
    page.replace("/*CARDS*/", json.dumps(cards, ensure_ascii=False).replace("<", r"\u003c")),
    encoding="utf8",
)
