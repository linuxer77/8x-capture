"""Synthetic still-frame baseline. Needs Pillow, fontconfig and Tesseract English."""
from PIL import Image,ImageDraw,ImageFont
import time,subprocess,re
for size in (12,16,22):
 for bg,ink in [('black','white'),('white','black')]:
  im=Image.new('RGB',(1920,1080),bg)
  font=ImageFont.truetype(subprocess.check_output(['fc-match','-f','%{file}','monospace']).decode(),size)
  rows=['Contact   alex@example.com','Phone     +1 202 555 0142','Key       DEMO_KEY_f7R3s8Y9','Issue     Capture failed']
  for i,row in enumerate(rows): ImageDraw.Draw(im).text((120,140+i*45),row,font=font,fill=ink)
  data=im.tobytes()
  start=time.perf_counter()
  txt=subprocess.check_output(['tesseract','stdin','stdout','--psm','11'],input=b'P6\n1920 1080\n255\n'+data).decode()
  print(size,bg,round(1000*(time.perf_counter()-start)),'ms',*[re.sub(r'\s','',r.split('   ')[-1]) in re.sub(r'\s','',txt) for r in rows[:3]])
