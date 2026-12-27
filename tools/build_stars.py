"""Bright Star Catalogue 5 (Hoffleit & Warren 1991) -> stars.json for build_data.py: [ra deg, dec deg, pm ra "/yr (cos dec included), pm dec, V, name, has a proper name]. J2000.
Usage: python3 tools/build_stars.py <bsc5.dat.gz> <starnames.json from d3-celestial> <output stars.json>"""
import gzip, json, sys
names={}
for hip,d in json.load(open(sys.argv[2])).items():
    hd=d.get("hd","").replace("HD","").strip()
    if hd: names[hd.split()[0]]=(d.get("name") or ((d.get("bayer") or d.get("flam") or "")+" "+d.get("c","")).strip(), bool(d.get("name")))
out=[]
for l in gzip.open(sys.argv[1],"rt",encoding="latin1"):
    l=l.rstrip("\n").ljust(197)
    if not l[75:77].strip() or not l[102:107].strip(): continue   # 14 entries have no position: novae and clusters
    ra=15*(int(l[75:77])+int(l[77:79])/60+float(l[79:83])/3600)
    de=(int(l[84:86])+int(l[86:88])/60+int(l[88:90])/3600)*(-1 if l[83]=="-" else 1)
    pr,pd=(float(l[148:154]) if l[148:154].strip() else 0),(float(l[154:160]) if l[154:160].strip() else 0)
    n=names.get(l[25:31].strip(),("",False))
    out.append([round(ra,5),round(de,5),pr,pd,float(l[102:107]),n[0],int(n[1])])
out.sort(key=lambda s:s[4])
json.dump(out,open(sys.argv[3],"w"),ensure_ascii=False)
print(len(out),out[:6],sum(s[4]<4.5 for s in out),sum(s[4]<3 for s in out))
