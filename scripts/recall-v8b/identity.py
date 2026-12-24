"""Learn a name span from independent synthetic expansions. Preserve the complete surface identity."""
from pathlib import Path
import re
from random import Random
import sys
import numpy as np
from sklearn.feature_extraction import DictVectorizer
from threadpoolctl import threadpool_limits

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/"recall-v8"))
from learn import TOKEN,token_features,training,classifier,CALENDAR
from ledger import digest

FAMILY="Perez Nord de-Luca Salim Ito Rivera Durand Grant Phelps Soto Weiss Silva Moore Tran Park Cole Crawford Finley Finch Chan Hartwell Baines Gupta Nakamura Haddad".split()
MIDDLE="Ana Sam Ivy Ben Tara Jo Eric Rae Jean Ali Mai Kai".split()


def augmented():
    rng=Random(829)
    for i,(text,name,*_) in enumerate(training()):
        other=rng.choice(MIDDLE)
        family=rng.choice(FAMILY)
        full=[name,name+" "+family,name+" "+other+" "+family][i%3]
        # Mark precisely the generated name, never tokens with a matching spelling elsewhere.
        match=re.search(r"\b"+re.escape(name)+r"\b",text)
        left,right=match.span()
        yield text[:left]+full+text[right:],left,left+len(full)


def role(text,start,end):
    if not (0<=start<end<=len(text)):
        return None
    value=text[start:end]
    words=value.split()
    if not (1<=len(words)<=4 and all(re.fullmatch(r"[A-Za-z][A-Za-z-]*",w) for w in words)):
        return None
    if any(w.lower() in CALENDAR for w in words):
        return None
    # The placeholder is local to this reading. It is never the identity key.
    symbol="Zelia" if "zelia" not in text.lower() else "Pavel"
    if symbol.lower() in text.lower():
        return None
    return " ".join(value.lower().split()),symbol.lower(),text[:start]+symbol+text[end:]


class Names:
    def __init__(self):
        rows,tags=[],[]
        for text,lo,hi in augmented():
            tokens=list(TOKEN.finditer(text))
            rows.extend(token_features([x[0] for x in tokens]))
            tags.extend(int(x.start()>=lo and x.end()<=hi) for x in tokens)
        self.features=DictVectorizer()
        with threadpool_limits(limits=1):
            self.model=classifier().fit(self.features.fit_transform(rows),tags)

    def version(self):
        return digest([self.features.get_feature_names_out().tolist(),
                       self.model.coef_.round(10).tolist(),self.model.intercept_.round(10).tolist()])

    def identify(self,text):
        words=list(TOKEN.finditer(text))
        if not 1<=len(words)<=128:
            return None
        values=self.features.transform(list(token_features([x[0] for x in words])))
        probs=self.model.predict_proba(values)[:,1]
        span=np.where(probs>=.5)[0].tolist()
        if not span or span!=list(range(span[0],span[-1]+1)) or min(probs[span])<.65:
            return None
        # Fail on a probable truncated name. Never silently join first names.
        for i in (span[0]-1,span[-1]+1):
            if (0<=i<len(words) and words[i][0].istitle() and words[i][0].lower() not in CALENDAR
                and words[i][0].lower() not in {"on","at","when","was","did","by","of","has","is","in","the"}):
                return None
        return role(text,words[span[0]].start(),words[span[-1]].end())
