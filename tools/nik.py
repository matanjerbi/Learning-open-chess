import json,re,sys
from collections import Counter
import nakdimon
F=dict(a='אֵיי',b='בִּי',c='סִי',d='דִּי',e='אִי',f='אֶף',g="גִ'י",h="אֵייץ'")
N=['','אַחַת','שְׁתַּיִם','שָׁלוֹשׁ','אַרְבַּע','חָמֵשׁ','שֵׁשׁ','שֶׁבַע','שְׁמוֹנֶה']
P=dict(K='מלך',Q='מלכה',R='צריח',B='רץ',N='פרש')
sq=lambda s:f'⟦{s}⟧'
def plain(t):
    t=re.sub('[\u200e\u200f]','',t).replace('׳',"'")
    t=t.replace('O-O-O','הצרחה גדולה').replace('O-O','הצרחה')
    t=re.sub(r'([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])([+#]?)',lambda m:f"{P[m[1]]} {'לוקח ' if m[3] else ''}{sq(m[4])}{' מט' if m[5]=='#' else ' שח' if m[5] else ''}",t)
    t=re.sub(r'\b([a-h])x([a-h][1-8])',lambda m:f'{sq(m[1])} לוקח {sq(m[2])}',t)
    t=re.sub(r'(?<!⟦)\b([a-h][1-8]?)\b(?!⟧)',lambda m:sq(m[1]),t)
    t=re.sub(r'[?!]{2,}|[()#+]',' ',t).replace(' – ',', ').replace('–',', ')
    t=re.sub(r'([א-ת])-⟦',r'\1⟦',t)
    return re.sub(r'\s+',' ',t).strip()
def letters(t):
    return re.sub(r'⟦([a-h])([1-8]?)⟧',lambda m:F[m[1]]+(' '+N[int(m[2])] if m[2] else ''),t)
if __name__=='__main__':
    T=json.load(open('texts.json'));fn=getattr(nakdimon,'diacritize',None);print(dir(nakdimon) if not fn else '')
    out={}
    for t in T:
        p=plain(t);q=re.sub(r'⟦(..?)⟧',lambda m:f' {m[1]} ',p)
        # מנקדים את הטקסט בלי סימוני משבצות, ומחזירים אותם אחר כך
        marks=re.findall(r'⟦..?⟧',p);d=fn(re.sub(r'⟦..?⟧','@',p));
        assert d.count('@')==len(marks),(p,d)
        for m in marks:d=d.replace('@',m,1)
        out[t]=d
    json.dump(out,open('nik.json','w'),ensure_ascii=False,indent=0)
    strip=lambda w:re.sub('[\u0591-\u05c7]','',w);G={}
    for d in out.values():
        for w in re.findall(r"[א-ת\u05b0-\u05c7']+",d):G.setdefault(strip(w),Counter())[w]+=1
    print(len(G));print(' '.join('/'.join(c) if len(c)>1 else next(iter(c)) for k,c in sorted(G.items())))
