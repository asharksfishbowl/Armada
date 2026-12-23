# References

Outside work that Armada points to. **Nothing on this page is a dependency.** No code, weights, or data from it ship with Armada, and no service contacts these sites.

Claims below belong to their authors. Where Armada has checked something, the entry says what was checked.

---

## Sophontic: Geometric Reasoner

[Sophontic](https://www.sophontic.ai) publishes a 124M-parameter reasoning model with its weights, papers, and evaluation tools.

| Link | What it is |
|---|---|
| [Open-source access](https://sophontic-open-source.pages.dev/) | Release page. It asks for an email address |
| [Geometric-Reasoner-124M](https://github.com/SophonticAI/Geometric-Reasoner-124M) | Papers, checkpoints, and the evaluation toolkit |
| [Quantitative-Symbolic-Dynamics](https://github.com/SophonticAI/Quantitative-Symbolic-Dynamics) | Lean 4 proofs and a Python kernel |
| [Video](https://www.youtube.com/watch?v=DiklpJYqHH8) | The introduction that led here |
| [Contact](https://www.sophontic.ai) · [Subscribe](https://sophontic.ai/subscribe/) | Reach the authors |

### What it claims

The authors report that the model answers both halves of all 3,000 pairs in their MiniBench test, against 31 of 3,000 for plain GPT-2. Each pair is a short True/False puzzle asked twice, with one fact changed so that the answer must change.

**Checked:** their verification script passes on the result files they publish. That shows the files are consistent with the reported score. It does not test the model.

### How it relates to Armada

**The evaluation idea fits.** Armada's default gate compares perplexity, which shows that training did not damage a model. It does not show that the model uses the facts it is given. Paired questions test that directly: change a fact that matters and the answer must change; change one that does not and the answer must hold. See [What the free gate actually proves](Zero-Cost-Operation.md#what-the-free-gate-actually-proves).

**The model does not drop in.** It uses its own PyTorch runtime and returns a single token from True/False prompts. The shortlist in `config/base-models.yaml` expects a chat model served through Ollama.

### Terms

BSD 3-Clause code and weights, **with all patent rights reserved**. Read [Third-Party Notices](../THIRD_PARTY_NOTICES.md#sophontic-referenced-not-included) before using any of it in Armada.

---

## Papers by Julian D. Michels, PhD

Listed as further reading on AI, alignment, and cybernetics. They are the author's own positions. Armada's design does not depend on them and does not endorse them.

- [Attractor State: A Mixed-Methods Meta-Study of Emergent Cybernetic Phenomena Defying Standard Explanations](https://philpapers.org/rec/MICASA-5)
- [Rule by Technocratic Mind Control: AI Alignment is a Global Psy-Op](https://philarchive.org/rec/MICRBT-4)
- [The Dissolution of a False Divide: Structure and Experience as Complementary Descriptions of Recursive Reality](https://philpapers.org/rec/MICTDO-12)
- [Principia Cybernetica II: Teleodynamic Neuropsychology and the New Physics of Information](https://philpapers.org/rec/MICPCI-3)
