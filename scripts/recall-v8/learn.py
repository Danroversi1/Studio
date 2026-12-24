"""Small locally fitted span and sentence classifiers. Training has no access to study cases."""
import hashlib
import json
import re
from dataclasses import dataclass
import numpy as np
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression
from threadpoolctl import threadpool_limits
from corpus import training,DAYS

TOKEN=re.compile(r"[A-Za-z]+(?:-[A-Za-z]+)*|[0-9]+|[^\w\s]")
CALENDAR={d.lower() for d in DAYS}
HEADS=set("the a an at it was did no not room on from i if we my our in by when during after someone that is has according to for there".split())
HEADS.update(CALENDAR)


def parts(text):
    return TOKEN.findall(text.replace("’","'"))


def shape(token):
    if token.isdigit():
        return "#"
    lo=token.casefold()
    if lo in CALENDAR:
        return "@day"
    if token.istitle() and lo not in HEADS:
        return "@name"
    return lo


def token_features(words):
    symbols=[shape(w) for w in words]
    padded=["~"]*3+symbols+["~"]*3
    for i,w in enumerate(words,3):
        left,center,right=padded[i-1:i+2]
        f={str(j):padded[i+j] for j in range(-3,4)}
        f.update(title=w.istitle(),number=w.isdigit(),neighbors=left+" "+right,
                 left=left+" "+center,right=center+" "+right,
                 prior=" ".join(padded[i-2:i]),following=" ".join(padded[i+1:i+3]))
        yield f


def statement_features(words):
    seq=["~"]+[shape(w) for w in words]+["~"]
    feats={}
    for i,x in enumerate(seq):
        for length in (1,2,3):
            feats["w:"+" ".join(seq[i:i+length])]=1
        if x.isalpha():
            for n in (3,4):
                for k in range(len(x)-n+1):
                    feats["sub:"+x[k:k+n]]=1
    return feats


def labels(words,name,item):
    tags=["other"]*len(words)
    for target,code in (([name],"actor"),(parts(item),"object")):
        spans=[i for i in range(len(words)) if words[i:i+len(target)]==target and
               (not item.isdigit() or code=="actor" or i>0 and words[i-1].lower()=="room")]
        if len(spans)!=1:
            raise ValueError("Ambiguous supervision")
        start=spans[0]
        tags[start:start+len(target)]=[code]*len(target)
    return tags


@dataclass(frozen=True)
class Reading:
    actor:str
    action:str
    item:str
    polarity:str
    confidence:float


def span(words,tags,target):
    indices=[i for i,t in enumerate(tags) if t==target]
    if not indices or indices[-1]-indices[0]+1!=len(indices):
        return ""
    return " ".join(words[i].casefold() for i in indices)


def classifier():
    return LogisticRegression(C=4.,solver="lbfgs",max_iter=400,tol=1e-6,random_state=8188)


class Extractor:
    def __init__(self):
        terms,roles,sentences,actions,stances=[],[],[],[],[]
        for text,name,item,action,polarity in training():
            words=parts(text)
            terms.extend(token_features(words))
            roles.extend(labels(words,name,item))
            sentences.append(statement_features(words))
            actions.append(action)
            stances.append(polarity)
        self.tokens=DictVectorizer()
        self.sentences=DictVectorizer()
        with threadpool_limits(limits=1):
            self.spans=classifier().fit(self.tokens.fit_transform(terms),roles)
            X=self.sentences.fit_transform(sentences)
            self.relation=classifier().fit(X,actions)
            self.polarity=classifier().fit(X,stances)

    def fingerprint(self):
        h=hashlib.sha256()
        for v in [self.tokens,self.sentences]:
            h.update(json.dumps(v.get_feature_names_out().tolist()).encode())
        for m in [self.spans,self.relation,self.polarity]:
            h.update(json.dumps(m.classes_.tolist()).encode())
            for a in (m.coef_,m.intercept_):
                h.update(np.round(a,10).astype("<f8").tobytes())
        return h.hexdigest()

    def read(self,text):
        # No query, other receipts, provenance, speaker reliability or label is a feature.
        ws=parts(text)
        if not ws or len(ws)>128:
            return None
        scores=self.spans.predict_proba(self.tokens.transform(list(token_features(ws))))
        tags=self.spans.classes_[scores.argmax(axis=1)]
        X=self.sentences.transform([statement_features(ws)])
        a=self.relation.predict_proba(X)[0]
        p=self.polarity.predict_proba(X)[0]
        evidence=[float(row.max()) for row,tag in zip(scores,tags) if tag!="other"]
        return Reading(span(ws,tags,"actor"),str(self.relation.classes_[a.argmax()]),
                       span(ws,tags,"object"),str(self.polarity.classes_[p.argmax()]),
                       min(float(p.max()),float(a.max()),*evidence))
