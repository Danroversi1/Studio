"""Pinned ONNX models. Local CPU only, one sentence or pair at a time."""
import hashlib
from pathlib import Path

BI = "Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/"
CE = "cross-encoder/ms-marco-MiniLM-L6-v2/resolve/233902d25c440f23af6f7d6e94d2946bac0bee0a/"
ASSETS = {
    "encoder.onnx": (BI + "onnx/model_quantized.onnx", "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1"),
    "bi-tokenizer.json": (BI + "tokenizer.json", "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0"),
    "reranker.onnx": (CE + "onnx/model.onnx", "5d3e70fd0c9ff14b9b5169a51e957b7a9c74897afd0a35ce4bd318150c1d4d4a"),
    "ce-tokenizer.json": (CE + "tokenizer.json", "d241a60d5e8f04cc1b2b3e9ef7a4921b27bf526d9f6050ab90f9267a1f9e5c66"),
}


def local(directory):
    import numpy as np
    import onnxruntime as ort
    import tokenizers
    if (np.__version__, ort.__version__, tokenizers.__version__) != ("2.3.5", "1.23.2", "0.22.1"):
        raise ValueError("Wrong local runtime versions")

    def verified(filename):
        data = (Path(directory) / filename).read_bytes()
        if hashlib.sha256(data).hexdigest() != ASSETS[filename][1]:
            raise ValueError("Incorrect model file: " + filename)
        return data

    options = ort.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL

    def model(weights, tokenizer):
        session = ort.InferenceSession(verified(weights), options, providers=["CPUExecutionProvider"])
        tok = tokenizers.Tokenizer.from_str(verified(tokenizer).decode())
        tok.no_padding()
        tok.no_truncation()

        def forward(text, pair=None):
            item = tok.encode(text, pair)
            if len(item.ids) > (256 if pair is None else 512):
                raise ValueError("Too many tokens. No truncation allowed.")
            feed = {k: np.asarray([seq], dtype=np.int64) for k, seq in (
                ("input_ids", item.ids), ("token_type_ids", item.type_ids), ("attention_mask", item.attention_mask))}
            return session.run(None, feed)[0][0].astype(np.float64)
        return forward

    encode = model("encoder.onnx", "bi-tokenizer.json")
    rerank = model("reranker.onnx", "ce-tokenizer.json")

    def vector(text):
        # All tokens visible, no padding. Pool token states, then L2 normalize.
        mean = encode(text).mean(axis=0)
        norm = np.linalg.norm(mean)
        if mean.shape != (384,) or not np.isfinite(norm) or norm == 0:
            raise ValueError("Invalid embedding")
        return mean / norm

    def pair(query, text):
        logits = rerank(query, text)
        if logits.shape != (1,) or not np.isfinite(logits[0]):
            raise ValueError("Invalid pair logit")
        return float(logits[0])
    return vector, pair
