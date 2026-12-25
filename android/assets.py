"""Use the shared studio, with Android-only startup preferences."""
from pathlib import Path
import re,sys,shutil
src=Path(__file__).resolve().parents[1]/'studio'
out=Path(sys.argv[1])
html=(src/'index.html').read_text().replace(' target="_blank"','')
html=html.replace('</style>','@media(max-width:410px){#speed svg{display:none}#current,#speed{padding:0 8px}nav{gap:5px}}\n</style>')
html=html.replace('</style>', '''@media (orientation:landscape){
 header{left:max(4vw,calc(var(--cut-left,0px) + 8px),env(safe-area-inset-left,0px))}
 nav,#modes{right:max(4vw,calc(var(--cut-right,0px) + 8px),env(safe-area-inset-right,0px))}
}
@media (orientation:landscape) and (min-width:741px) and (min-height:561px){#modes{right:auto}}
</style>''')
for name in re.findall(r'<script src="(.*?)">',html):
    shutil.copyfile(src/name,out/name)
play=out/'play.js'
js=play.read_text()
assert 'palette();controls();size();' in js
play.write_text(js.replace('palette();controls();size();','palette();controls();size();')+'\n'+Path('startup.js').read_text())
(out/'index.html').write_text(html)
