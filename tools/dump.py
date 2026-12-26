import subprocess,time,atexit,json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8127','-d','/home/claude/learning-open-chess/www'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);atexit.register(srv.kill);time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page();pg.goto('http://localhost:8127');pg.wait_for_timeout(500)
    t=pg.evaluate("[...new Set(__t.BOOK.flatMap(o=>[...o.intro.map(x=>x[1]),...o.lines.flatMap(l=>__t.lineScenes(l).filter(s=>!s.fast).map(s=>(s.head?s.head+'. ':'')+s.text))]))]")
json.dump(t,open('texts.json','w'),ensure_ascii=False)
print(len(t),sum(len(x) for x in t))
