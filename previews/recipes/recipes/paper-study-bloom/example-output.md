# Three independent orchestrators, one shared paper study

Tested on Rakitsu `v0.4.0-alpha.1` with Qwen3 4B for the discussion
and Qwen2.5-Coder 3B for implementation.

| Rakitsu orchestrator | Agent | Run and handoff |
| --- | --- | --- |
| PaperReading | PaperReader | Explains the paper, then runs again to respond to the reviewer |
| DesignCritique | DesignReviewer | Reads the opening and challenges it with a one-bit collision |
| Implementation | Implementer | Receives the complete discussion and generates two methods in the starter |

Each CLI execution used its role’s configuration and a fresh checkpoint directory.
The launcher passed handoff text explicitly. It saved the transcript and
generated methods for review before any test executed the code.

All four independent tests passed on the generated module, preserved as
`captured-implementation.py` in the ZIP.

| Probe | Bloom candidate | Exact result |
| --- | --- | --- |
| Inserted value | True | True |
| Absent sample | Possible or absent | False |
| Forced one-bit collision | True | False |
| Empty filter | False | False, exact lookup skipped |

The sample uses an in-memory exact set. The tests verify correctness;
the experiment did not measure a performance gain.

## Captured discussion

### PaperReader opening

- **Candidate vs. Exact Match**: A candidate is a potential match identified by a Bloom filter (all hashed bits set), but it may not be exact due to collisions. An exact match requires a direct lookup in the actual data structure.
- **Implementation Risk**: Collisions can lead to false positives, where the filter incorrectly indicates membership when the element is not present.
- **Lookup Rule Clarification**: The filter checks if all hashed bits are set (indicating a candidate), but confirms exactness only through a separate exact lookup (e.g., hash table check).

### DesignReviewer critique

**Challenge:**
1. **One-Bit Collision Case:**
   - **Candidate Result:** True (filter indicates presence due to a collision).
   - **Exact Result:** False (element is not actually present).

2. **Empty Filter Case:**
   - **Candidate Result:** False (no bits are set, so no candidate).
   - **Exact Result:** False (element is not in the data structure).

**Clarifying Question:**
In the empty filter case, if you insert an element and then look it up, what are the candidate and exact results? (This tests whether the filter’s behavior changes after insertion.)

### PaperReader reply

- **One-Bit Collision Case**: A candidate is flagged true (filter indicates presence) due to a collision, but the exact lookup confirms false (element not present), highlighting the risk of false positives.
- **Empty Filter Case**: Candidate is false (no bits set), and exact is false (element not in the set), aligning with the filter’s initial state.
- **Post-Insertion Scenario**: After inserting an element, the candidate becomes true (bits set), but the exact lookup confirms true if the element is indeed in the data structure, validating the filter’s role as a screening tool.
