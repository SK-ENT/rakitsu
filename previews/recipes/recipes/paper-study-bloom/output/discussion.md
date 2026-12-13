## PaperReader opening

- **Candidate**: A result from a Bloom filter indicating a possible match, but not a definitive one. It requires confirmation via an exact lookup.\
- **Exact match**: A verified presence in the dataset, confirmed through direct checking (e.g., a hash table or database).\
- **Risk**: False positives (candidates) may incorrectly flag elements as present, leading to errors in systems relying on Bloom filters for quick screening.

## DesignReviewer critique

**Challenge:**\
1. **One-Bit Collision Case**:\
   - **Expected Candidate**: Yes (the bit is set due to a collision).\
   - **Exact Result**: Depends on whether the element is actually in the set. If the element is present, the exact result is "yes"; if not, it’s a **false positive** (exact result is "no").\

2. **Empty Filter Case**:\
   - **Expected Candidate**: No (all bits are 0).\
   - **Exact Result**: No (nothing is in the set).\

**Clarifying Question**:\
In the one-bit collision scenario, if the element being looked up is **not** the one that caused the collision (e.g., a third element hashes to the same bit), would the filter still return a candidate, and how does this relate to the paper’s risk of false positives?

## PaperReader reply

- **One-bit collision**: A candidate is returned if the bit is set, regardless of which element caused the collision, as the filter cannot distinguish between elements.\
- **Exact result**: Depends on the actual presence of the element; a candidate may be a false positive if the element is not in the set.\
- **False positive risk**: The filter’s candidate status does not guarantee presence, aligning with the paper’s warning about collisions leading to incorrect conclusions.
