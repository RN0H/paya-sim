#!/usr/bin/env python3
"""
Writes ONNX files made by the official `onnx` package (not by our own
writer), so the A4 reader is tested against files it didn't produce, plus
ONNX Runtime's outputs for them. One-off fixture tool, not part of the
build: `pip install onnx onnxruntime numpy`, then
`python3 scripts/policy-reference-onnx.py`. The outputs are PROTECTED test
data under tests/fixtures/policies/.
"""
import json
import numpy as np
import onnx
import onnxruntime as ort
from onnx import TensorProto, helper, numpy_helper

OUT = "tests/fixtures/policies/"
rng = np.random.default_rng(7)


def w(*shape):
    return (rng.integers(-2048, 2048, size=shape) / 2048).astype(np.float32)


def model(nodes, inits, outputs, name):
    g = helper.make_graph(
        nodes, name,
        [helper.make_tensor_value_info("obs", TensorProto.FLOAT, ["batch", 4])],
        outputs, initializer=inits,
    )
    m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)], producer_name="onnx-helper", ir_version=9)
    onnx.checker.check_model(m, full_check=True)
    return m


# 4 -> 8 (MatMul + Add, ELU alpha 0.5) -> 6 (Gemm transB=0, Tanh) -> 3 (Gemm transB=1, linear),
# with a second "log_std" output that the runner must ignore. Weights of the
# middle layer use float_data (typed field) instead of raw_data.
W0, b0, W1, b1, W2, b2 = w(4, 8), w(8), w(8, 6), w(6), w(3, 6), w(3)
W1_t = helper.make_tensor("W1", TensorProto.FLOAT, [8, 6], W1.flatten().tolist())
mlp = model(
    [
        helper.make_node("MatMul", ["obs", "W0"], ["h0"]),
        helper.make_node("Add", ["h0", "b0"], ["h1"]),
        helper.make_node("Elu", ["h1"], ["h2"], alpha=0.5),
        helper.make_node("Gemm", ["h2", "W1", "b1"], ["h3"]),
        helper.make_node("Tanh", ["h3"], ["h4"]),
        helper.make_node("Gemm", ["h4", "W2", "b2"], ["mean"], transB=1),
        helper.make_node("Identity", ["log_std_param"], ["log_std"]),
    ],
    [numpy_helper.from_array(W0, "W0"), numpy_helper.from_array(b0, "b0"), W1_t,
     numpy_helper.from_array(b1, "b1"), numpy_helper.from_array(W2, "W2"), numpy_helper.from_array(b2, "b2"),
     numpy_helper.from_array(np.full(3, -0.5, np.float32), "log_std_param")],
    [helper.make_tensor_value_info("mean", TensorProto.FLOAT, ["batch", 3]),
     helper.make_tensor_value_info("log_std", TensorProto.FLOAT, [3])],
    "reference_mlp",
)
onnx.save(mlp, OUT + "reference-mlp.onnx")

# Not an MLP: a Softmax in the chain must be refused.
softmax = model(
    [helper.make_node("Gemm", ["obs", "W", "b"], ["h"], transB=1), helper.make_node("Softmax", ["h"], ["out"])],
    [numpy_helper.from_array(w(2, 4), "W"), numpy_helper.from_array(w(2), "b")],
    [helper.make_tensor_value_info("out", TensorProto.FLOAT, ["batch", 2])],
    "softmax_head",
)
onnx.save(softmax, OUT + "reference-softmax.onnx")

inputs = [[0, 0, 0, 0], [0.5, -1, 2, -0.25], [-3, 3, 1.5, 0.75]]
sess = ort.InferenceSession(OUT + "reference-mlp.onnx")
outs = [sess.run(["mean"], {"obs": np.array([x], np.float32)})[0][0].tolist() for x in inputs]
with open(OUT + "reference-mlp.ort.json", "w") as f:
    json.dump({"note": "ONNX Runtime " + ort.__version__ + " (float32) outputs for reference-mlp.onnx", "inputs": inputs, "outputs": outs}, f, indent=1)
    f.write("\n")
print("wrote reference-mlp.onnx, reference-softmax.onnx, reference-mlp.ort.json")

# A7: an exported input normaliser, (obs - mean) / std, as Sub then Div by
# initializers in front of the first layer (std as [1, 4], mean as [4]),
# then a scalar Div (an observation scale). Its own generator, so the files
# above stay byte-identical when this script is re-run.
rng = np.random.default_rng(11)
mean = w(4)
std = (1 + rng.integers(0, 2048, size=(1, 4)) / 1024).astype(np.float32)
V0, c0, V1, c1 = w(4, 5), w(5), w(2, 5), w(2)
norm = model(
    [
        helper.make_node("Sub", ["obs", "obs_mean"], ["n0"]),
        helper.make_node("Div", ["n0", "obs_std"], ["n1"]),
        helper.make_node("Div", ["n1", "obs_scale"], ["n2"]),
        helper.make_node("MatMul", ["n2", "V0"], ["h0"]),
        helper.make_node("Add", ["h0", "c0"], ["h1"]),
        helper.make_node("Relu", ["h1"], ["h2"]),
        helper.make_node("Gemm", ["h2", "V1", "c1"], ["actions"], transB=1),
    ],
    [numpy_helper.from_array(mean, "obs_mean"), numpy_helper.from_array(std, "obs_std"),
     numpy_helper.from_array(np.array(2, np.float32), "obs_scale"),
     numpy_helper.from_array(V0, "V0"), numpy_helper.from_array(c0, "c0"),
     numpy_helper.from_array(V1, "V1"), numpy_helper.from_array(c1, "c1")],
    [helper.make_tensor_value_info("actions", TensorProto.FLOAT, ["batch", 2])],
    "reference_normalized",
)
onnx.save(norm, OUT + "reference-normalized.onnx")

# A Sub after the first layer isn't input scaling: it must be refused.
midway = model(
    [helper.make_node("Gemm", ["obs", "W", "b"], ["h"], transB=1), helper.make_node("Sub", ["h", "c"], ["out"])],
    [numpy_helper.from_array(w(2, 4), "W"), numpy_helper.from_array(w(2), "b"), numpy_helper.from_array(w(2), "c")],
    [helper.make_tensor_value_info("out", TensorProto.FLOAT, ["batch", 2])],
    "sub_midway",
)
onnx.save(midway, OUT + "reference-sub-midway.onnx")

sess = ort.InferenceSession(OUT + "reference-normalized.onnx")
outs = [sess.run(["actions"], {"obs": np.array([x], np.float32)})[0][0].tolist() for x in inputs]
with open(OUT + "reference-normalized.ort.json", "w") as f:
    json.dump({"note": "ONNX Runtime " + ort.__version__ + " (float32) outputs for reference-normalized.onnx", "inputs": inputs, "outputs": outs}, f, indent=1)
    f.write("\n")
print("wrote reference-normalized.onnx, reference-sub-midway.onnx, reference-normalized.ort.json")
