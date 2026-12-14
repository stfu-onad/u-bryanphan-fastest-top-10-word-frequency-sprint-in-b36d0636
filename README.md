[![a](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/competitions/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![a](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/stfu-onad/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/competitions/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![a](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/stfu-onad/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/competitions/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

# Fastest Top-10 Word Frequency Sprint

Counts word frequencies in a single input file and writes the top 10
`<word> <count>` lines, ordered by count descending then lexicographically
ascending, in Node.js (standard library only).

`main.ts` reads one `/input/<id>.in` file (honouring `MAKEFUN_INPUT_DIR` /
`MAKEFUN_OUTPUT_DIR`) as raw bytes and tokenizes without decoding the whole
input. Words can be up to 3000 letters and the tests include engineered hash
collisions, so the custom open-addressing hash table always verifies entries
with an exact byte comparison before incrementing a count. A final selection
pass extracts the ten best entries under the required ordering.

Entry for the make.fun bounty
[u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/competitions/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636).
