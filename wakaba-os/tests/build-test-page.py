# Builds tests/test.html = simulated backend (mock.js) + the app page.
import os
d=os.path.dirname(os.path.abspath(__file__))
page=open(os.path.join(d,'..','claude-artifact','wakaba-os-page.html')).read()
mock=open(os.path.join(d,'mock.js')).read()
open(os.path.join(d,'test.html'),'w').write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script>'+mock+'</script></head><body style="margin:0">'+page+'</body></html>')
print('built tests/test.html')
