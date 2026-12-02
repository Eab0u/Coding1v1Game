# Authoring and publishing problems

Only use original statements and solutions. Keep drafts and generated hidden tests on the server; do not import this directory into client code.

Save your authored draft as a JSON file. Run `npm run problems -- validate path/to/draft.json` to validate without database writes. Run `npm run problems -- publish path/to/draft.json` to revalidate and atomically insert a published problem. Both commands require `.env` with an isolated Judge0 deployment (`JUDGE0_URL`, `JUDGE0_PYTHON_LANGUAGE_ID`, optional `JUDGE0_AUTH_TOKEN`). Publishing also requires `DATABASE_URL` and the existing migrations. No code is ever run locally. The command uses each draft's CPU and memory limits, rather than the environment defaults for player submissions.

Draft JSON fields:

- `slug`, `title`, `statement`, `constraints`, `functionName`, `functionSignature`, `difficulty` (`easy`, `medium`, `hard`), and nonempty `topics`.
- `examples`: objects with JSON `args`, JSON `expected`, and an `explanation`. Include these examples in the statement shown to players as well.
- `referenceSolution` and `bruteForceSolution`: Python source defining the named function. The brute force must be correct on small inputs and CPU-timeout on every large benchmark. Crashes, wrong answers and infrastructure failures do not qualify as timeouts.
- `generator`: `seed` (unsigned 32-bit integer) and `args` specifications. An argument can be `{ "kind": "integer", "min": 0, "max": 10 }` or `{ "kind": "integer-array", "min": -10, "max": 10, "minLength": 0, "maxLength": 20 }`. Values are bounded to ±1,000,000; random arrays are limited to 50 entries. This initial declarative generator supports integer/array problems; extend it with tests for other problem families. It never evaluates author-supplied JavaScript or Python on the host.
- `tests`: 2–100 JSON `{ "args": [...], "expected": ... }` cases, including ordinary edge cases and at least one largest-input case marked `"benchmark": true`. Large inputs and expected outputs are authored explicitly in JSON; their bounds should exercise the stated complexity. The reference must pass all authored cases. Brute force must pass examples and ordinary cases.
- `cpuLimitMs` (100–30,000), `memoryLimitKb` (16,384–262,144).

The seeded generator produces 2,000 small inputs. Reference and brute force run in separate Python namespaces with independent argument copies and must agree on every input. Batches of 100 comparisons run through the sandbox; benchmark runs are repeated three times by the judge. Authored expected outputs also guard against two implementations sharing the same bug. Authors remain responsible for mathematical correctness and coverage of boundary cases.

After successful validation, publication inserts all public metadata, private solutions, generated-test specification, a SHA-256 draft digest, validation version/count and the example/hidden suite in one statement. Slugs are immutable: an existing slug causes an error, preserving suites already used by matches. Publish revisions under new slugs. There is no cached validation approval to reuse after changing a draft. A failed validation or unavailable sandbox produces no database write.

The pipeline has no published catalog yet; the original drafts below are awaiting sandbox validation. Problems 1–20 and real sandbox validation remain separate backlog work. Unit tests mock sandbox results and exercise SQL with embedded Postgres; they do not execute Python. Before enabling ranked play, smoke-test CPU limits, network isolation and memory enforcement on the actual sandbox deployment.

Run `npm run problems -- validate --launch` for drafts 1–20 or `npm run problems -- validate --expansion` for drafts 21–60. Batch validation prints a JSON array in input order. Each completed draft has a `path` and either a `result` or an `error`. A draft validation failure sets a nonzero exit status and the batch continues. If Judge0 becomes unavailable, the batch exits nonzero and prints the results collected before the interruption.

## Original problem drafts

### Relay Alternating Uplink (draft 61)

The first Hard draft counts longest strictly increasing subsequences that
alternate parity, with distinct slot choices counted modulo 1,000,000,007.
The reference compresses reading values and keeps one Fenwick tree per parity.
Each query reads smaller ranks of the opposite parity and merges the counts
of tied longest chains. This takes O(n log n) time and O(n) space. The
quadratic baseline considers every earlier slot for each endpoint.

Two 100,000-reading benchmarks cover equal readings and increasing pairs
with alternating parity. Equal readings give 100,000 singleton choices.
The paired log gives two independent choices per value, so its answer is
2^50,000 modulo 1,000,000,007. The draft is outside the fixed launch and
expansion batches. Validate it individually with
`npm run problems -- validate problems/drafts/relay-alternating-uplink.json`.
The 2-second CPU and 128-MiB limits await isolated Judge0 validation.

### Relay Capture Charge

Find the largest sum of a contiguous capture whose length is between the given
minimum and twice that minimum. The reference uses prefix sums and a monotonic
deque. At each exclusive end, eligible starts lie between `end - 2 * minimum`
and `end - minimum`, inclusive. The deque tracks the smallest eligible prefix
sum in O(n) total time and O(n) space. The baseline enumerates captures with
running sums in O(n * minimum) time.

Fixture tests compare the deque against enumeration on 2,000 seeded logs.
Two 100,000-reading benchmarks cover a sum beyond 32-bit range and alternating
charges with repeated prefix sums. Isolated Judge0 validation is pending.

Run `npm run problems -- validate problems/drafts/relay-capture-charge.json` to validate.

### Relay Shared Channels

`drafts/relay-shared-channels.json` asks for the maximum bitwise AND of two
relays at distinct positions. The reference considers channels from the highest
bit down. A candidate is feasible when at least two masks contain all its bits.
Every higher bit outweighs the sum of all lower bits, so the reference keeps each
feasible bit. This uses O(20n) time and O(1) extra space.

The quadratic baseline compares every pair. The two 100,000-relay benchmarks
use a rare highest-channel pair and repeated single-channel masks. Fixture
tests check their answers and compare the greedy scan with pair enumeration on
2,000 seeded logs. The Python implementations and proposed 1-second CPU and
64-MiB limits still need isolated Judge0 validation.

Validate with: npm run problems -- validate problems/drafts/relay-shared-channels.json

### Relay Single Peak

Count contiguous captures whose maximum occurs exactly once. For each possible
peak, two monotonic stack passes find the nearest equal or greater reading on
each side. Multiply the available start and end choices to count that peak's
captures. The reference uses O(n) time and space. The baseline examines every
capture in O(n²) time and O(1) auxiliary space.

Fixture tests compare the boundary count with direct enumeration on 2,000 seeded
logs and check flat and strictly rising 100,000-reading benchmarks. Isolated
Judge0 validation is pending.

### Relay Pair Spread

Sum the absolute offset difference over all unordered pairs. After sorting,
each offset contributes its value times the number of earlier offsets minus
their sum. The reference takes O(n log n) time and O(n) space. The baseline
enumerates all pairs in O(n²) time and O(1) auxiliary space.

Fixture tests check 2,000 seeded logs against pair enumeration and verify
two 100,000-offset benchmarks using closed-form answers. Isolated Judge0
validation is pending.

### Relay Charge Batches

Maximize the number of disjoint contiguous batches whose signed charge sums
equal a target. Taking the first batch to finish leaves at least as much room
for later batches as any other first choice. A set of prefix sums finds each
earliest finish in O(n) total time and O(n) space. The baseline uses dynamic
programming to check every possible batch in O(n²) time and O(n) space.

Fixture tests compare earliest finish with span enumeration on 2,000 seeded
logs and verify two 100,000-reading benchmarks. Isolated Judge0 validation is
pending.

### Relay Spectrum Airtime

Sum the durations of contiguous recordings with exactly the target number of
distinct channels. The reference takes the difference of two at-most totals.
For each right endpoint, a sliding window gives the longest valid recording,
and the shorter suffix lengths sum to a triangular number. The reference uses
O(n) time and O(min(n, target)) auxiliary space. The baseline enumerates
recordings in O(n²) worst-case time.

Fixture tests compare the algorithms on 2,000 seeded logs and check two
100,000-reading benchmarks with uniform and alternating channels. Isolated
Judge0 validation is pending.

### Relay Linked Pairs

Count unordered pairs of relays that can reach each other through bidirectional
links proposed by signed offsets. The reference visits each connected component
once and adds the number of pairs within it. There are at most as many proposed
links as relays, so the traversal uses O(n) time and space. The baseline repeats
the traversal from every relay, taking O(n²) time in the worst case.

Fixture tests compare reachability and component merges on 2,000 seeded networks
and verify two 100,000-relay benchmarks with one long path and two disjoint paths.
Isolated Judge0 validation is pending.

### Relay Polarity Repair

Maximize the sum of a nonempty interval after optionally reversing one
reading's sign. Track the best interval ending at each position with zero
repairs and with one repair. The reference takes O(n) time and O(1) auxiliary
space. The quadratic baseline enumerates intervals and tracks the smallest
reading in each, since reversing a negative minimum gives the greatest gain.

Fixture tests enumerate repair positions on 2,000 seeded logs and verify two
100,000-reading benchmarks. The negative log favors repairing a singleton,
and the positive log favors leaving the entire interval intact. Isolated
Judge0 validation is pending.

### Relay Outage Exposure

Sum the lengths of captures containing exactly one outage. For each right
endpoint, valid starts fall strictly after the penultimate outage and at or
before the latest outage. Their lengths form an arithmetic progression.
Tracking the two outage positions takes O(n) time and O(1) auxiliary space.
The baseline extends each possible start until the second outage, taking
O(n²) time in the worst case and O(1) auxiliary space.

Fixture tests check examples and boundary cases, 2,000 seeded logs, and two
100,000-reading benchmarks with central and trailing outages. Isolated
Judge0 validation is pending.

### Relay Dispatch Audit

Sum the minimum hop counts from station 0 to every reachable station.
Stations reachable within a fixed number of hops form a prefix because
each station can send to every later station within its reach. The reference
scans each breadth-first layer to find the end of the next prefix, then adds
the new stations' hop counts together. It takes O(n) time and O(1) auxiliary
space. The baseline checks every earlier station for each destination,
taking O(n²) time and O(n) space.

Fixture tests compare the layer scan with explicit hop enumeration on 2,000
seeded networks and check three 100,000-station benchmarks. Isolated Judge0
validation is pending.

### Relay Harmonic Captures

Count contiguous captures whose greatest common divisor equals a target.
The reference groups suffixes ending at each pulse by their divisor and
tracks their multiplicities. Each distinct divisor is at most half its
predecessor, so there are O(log M) groups for a maximum pulse count M.
The reference uses O(n log M) GCD calls and O(log M) auxiliary space.
The baseline scans each start separately and uses O(n²) GCD calls.

Fixture tests compare grouped suffixes with direct enumeration on 2,000
seeded logs and verify two 100,000-pulse benchmarks with counts above the
signed 32-bit limit. Isolated Judge0 validation is pending.

### Relay Ramp Repair

Find the longest strictly increasing contiguous run after discarding at most
one reading. The reference tracks the best run ending at each position with
and without a deletion. It can bridge a discarded reading only when the
retained neighbors are strictly increasing. It takes O(n) time and O(1)
auxiliary space. The quadratic baseline tries each possible deletion and
scans the remaining readings.

Fixture tests compare the recurrence with exhaustive deletion on 2,000 seeded
logs and check three 100,000-reading benchmarks. Isolated Judge0 validation
is pending.

### Relay Drop Audit

Count pairs whose drop meets an inclusive threshold and whose positions are
within a fixed reach. The reference expires earlier readings as the window
advances and uses a Fenwick tree over compressed reading values to query
how many eligible readings meet the threshold. It takes O(n log n) time
and O(n) space. The baseline scans the preceding readings within reach,
which takes quadratic time when the reach is proportional to the input size.

Fixture tests compare the window with exhaustive pair enumeration on 2,000
seeded inputs and check three 100,000-reading benchmarks using closed-form
counts. Isolated Judge0 validation is pending.

### Relay Median Coverage

Count captures whose lower median meets a required strength. Map qualifying
readings to +1 and the rest to -1. A capture qualifies when its balance is
strictly positive. Each new prefix differs from the previous one by one, so
the reference updates the number of earlier prefixes strictly below it by
crossing a single frequency bucket. This takes O(n) time and O(n) space.
The quadratic baseline counts qualifying readings separately for each start.

Fixture tests sort captures on 2,000 seeded inputs and verify three
100,000-reading benchmarks with rising, falling and revisited balances.
Isolated Judge0 validation is pending.

### Relay Noise Threshold

Count contiguous captures whose bitwise XOR is strictly below a limit.
The reference queries a binary trie of earlier prefix masks before inserting
the current prefix. It takes O(10n) time and at most 2,047 trie nodes. The
quadratic baseline visits every capture and updates its running XOR.

Two 100,000-reading benchmarks exercise repeated zero masks and a full
cycle of prefix masks. Fixture tests compare the trie with exhaustive
enumeration on 2,000 seeded inputs and verify the benchmark counts by
counting qualifying prefix pairs. Isolated Judge0 validation is pending.

### Relay Mask Captures

Count contiguous captures whose combined flags exactly match a target mask.
The reference groups suffixes by their bitwise OR and tracks how many
suffixes share each mask. Extending a suffix can only add bits, so there
are at most 21 distinct masks per endpoint and the reference uses O(20n)
time and O(20) auxiliary space. The baseline scans each start separately.

Two 100,000-reading benchmarks cover zero masks and alternating flags.
Both have counts beyond the signed 32-bit limit. Fixture tests compare
the grouped suffix counts with exhaustive enumeration on 2,000 seeded
inputs. Isolated Judge0 validation is pending.

### Relay Interval Minima

Sum the lowest readings of all nonempty contiguous intervals. The reference
groups suffixes by their current minimum, using an increasing stack and a
running sum. Each group is pushed and popped at most once, giving O(n) time
and O(n) space. The quadratic baseline visits every interval and maintains
its minimum as the right endpoint moves.

Two 100,000-reading benchmarks exercise duplicate negative minima and
maximum stack depth with strictly increasing readings. Fixture tests compare
the stack against direct enumeration on 2,000 seeded inputs. Isolated Judge0
validation is pending.

### Relay Descending Triples

Count strictly decreasing selections of three readings in chronological
order. The reference compresses strengths into descending ranks and tracks
earlier readings and decreasing pairs with two Fenwick trees. Querying
strictly higher strengths excludes ties. The reference takes O(n log n)
time and O(n) space. The quadratic baseline counts valid choices on both
sides of each middle reading.

Two 100,000-reading benchmarks cover descending groups of repeated values
with a count above 32-bit range and distinct increasing values with no valid
triples. Fixture tests compare the Fenwick approach with exhaustive
enumeration on 2,000 seeded inputs. Isolated Judge0 validation is pending.

### Relay Surge Span

Find the shortest span of at least two signed energy readings that reaches
a threshold, returning the earliest start when lengths tie. The reference
admits prefix sums into a monotonic deque only once their starts are two
readings behind the current end. Each candidate enters and leaves at most
once, giving O(n) time and space. The baseline scans forward from every
start in O(n²) time.

Two 100,000-reading benchmarks cover alternating changes that require
three readings and a uniform array whose sum reaches 100 billion only at
full length. Fixture tests compare the deque against exhaustive search on
2,000 seeded inputs. Isolated Judge0 validation is pending.

### Relay Upgrade Wait

Sum the clockwise distance from each relay to its first strictly greater
reading, counting zero when none exists. The reference scans the ring twice
with a monotonic stack, adding each wait when a greater reading resolves it.
Each relay enters and leaves the stack at most once, giving O(n) time and
O(n) space. The baseline scans clockwise separately from each relay.

Two 100,000-relay benchmarks cover equal readings and descending readings
that require wrapping and produce a sum above the signed 32-bit limit.
Fixture tests compare the approaches on 2,000 seeded cases. Isolated Judge0
validation is pending.

### Relay Delay Debt

Sum the positive offset drops across all pairs of packets in arrival
order. The O(n log n) reference compresses offsets and uses two Fenwick
trees to track the counts and sums of earlier offsets. For each packet,
the contribution is the sum of greater earlier offsets minus their count
times the current offset. The quadratic baseline enumerates every pair.

Two 100,000-packet benchmarks cover distinct descending offsets and
alternating signed extremes. Fixture tests compare both algorithms on
2,000 seeded inputs. Isolated Judge0 validation is pending.

### Relay Neutral Signals

Count contiguous intervals with zero bitwise XOR. An interval cancels
when its two boundary prefixes have the same XOR. The reference counts
matching prefixes in O(n) time with 1,024 counters. The quadratic baseline
enumerates intervals while maintaining their running XOR.

The 100,000-reading benchmarks use all-zero masks to exercise totals above
the signed 32-bit range and alternating nonzero masks that cancel only at
lengths divisible by four. Fixture tests compare prefix counting with direct
enumeration on 2,000 seeded cases.

### Relay Ring Sampling

Maximize the total signed reading from stations on a ring when any two
sampled stations must be separated by at least two unselected stations
in each direction. At most one of the first two stations can be sampled.
Fixing that choice leaves a linear dynamic program, with each selection
extending the best total from three positions earlier. The reference
uses O(n) time and O(1) extra space. The baseline fixes the first sampled
station and recomputes the remaining suffix in O(n²) total time.

Two 100,000-station benchmarks cover the maximum uniform positive total
and periodic positive readings among negative values. Fixture tests compare
the recurrence against exhaustive selections on 2,000 seeded cases.
Isolated Judge0 validation is pending.

### Relay Volatility Budget

Sum each contiguous review's spread multiplied by its length. The linear
reference uses monotonic stacks to assign each review's maximum and minimum
to the rightmost occurrence of that value. If an extremum has `L` possible
starts and `R` possible ends, the lengths of those reviews sum to
`L * R * (L + R) / 2`. The quadratic baseline expands each possible start
while maintaining both extrema. The 100,000-reading benchmarks cover a
constant series and alternating extremes. The alternating series has a
spread of 40 for every review of length two or more.

### Relay Activation Waves

Count first-time relay activations round by round. The relays activated so
far always form a prefix. Every newly reached relay beyond that prefix is
covered by the signal that extends farthest, so each new wave is a contiguous
range. The reference scans each wave once in O(n) time and uses O(1) space
apart from the returned counts. The breadth-first baseline enumerates every
outgoing signal from each reached relay and takes O(n²) time in dense cases.

Two 100,000-relay benchmarks cover overlapping signals that reach the last
relay in two rounds and a dense reachable prefix whose signals all stop at
the same boundary. Fixture tests compare the frontier scan with direct
signal propagation on 2,000 seeded inputs. Isolated Judge0 validation is pending.

### Relay Sync Windows

Count blocks of signed clock corrections whose lengths are within inclusive
bounds and whose sums are divisible by a given period. At each ending prefix,
count matching prefix residues among the eligible starts. The minimum length
determines which start enters the frequency map, and the maximum length
determines which one expires. The reference uses O(n) time and O(n) space.
The baseline enumerates candidate blocks in O(n × max_len) time.

Two 100,000-tick benchmarks cover a count above the signed 32-bit limit and
alternating corrections with a restrictive minimum length. Fixture tests
verify the benchmark answers and compare both approaches on 2,000 seeded inputs.
The Python solutions and proposed 2-second CPU and 64-MiB limits await
isolated Judge0 validation.

### Relay Shield Panels

Find the largest rectangle that fits across whole wall sections of varying
widths and heights. An increasing stack stores each active height and its
earliest horizontal offset. A drop closes taller rectangles and passes their
earliest offset to the incoming height. Equal heights retain the earlier
start. Each height is pushed and popped at most once, giving O(n) time and
O(n) space. The baseline expands every span in O(n²) time.

Two 100,000-section benchmarks cover a maximum-width, maximum-height plateau
and strictly rising heights that fill the stack. Their answers are
1,000,000,000,000,000 and 2,500,050,000. Data-only tests check examples and
hidden fixtures, compare both approaches on 2,000 seeded cases, and verify
the large answers independently. The private draft awaits sandbox validation
of its Python solutions and proposed 2-second CPU and 64-MiB limits.

Validate with `npm run problems -- validate problems/drafts/relay-shield-panels.json`.

### Relay Channel Return

Maximize the signed gain of a span with two matching endpoint channels.
For each channel, store the smallest prefix sum immediately before a
previous occurrence. Subtract it from the current inclusive prefix before
recording the current occurrence. This takes O(n) time and O(k) space for
k distinct channels. The quadratic baseline scans every endpoint pair.

Data-only tests compare 2,000 seeded inputs and check three 100,000-packet
benchmarks covering an all-positive span, distinct channels and an
all-negative span. The Python solutions and CPU limits await isolated
Judge0 validation.

### Relay Maintenance Cut

Remove one fixed-length block and minimize the largest surviving signal jump.
Each candidate keeps the maximum gap on either side and may add one gap
across the cut. A running prefix maximum and a precomputed suffix maximum
give O(n) time and O(n) space. The baseline joins and scans each candidate
in O((n - k + 1)(n - k)) time for cut length k.

The data-only tests compare both approaches on 2,000 seeded inputs. The
100,000-reading benchmarks cover a ramp and a single extreme spike. They
require about 2.5 billion and 10 billion baseline gap comparisons, respectively.
The Python solutions and proposed limits await isolated Judge0 validation.

### Relay Packet Consolidation

Merge packet bundles at minimum total cost. In an optimal merge tree,
the two smallest sizes can occupy a deepest sibling pair by swapping
leaves. Contracting that pair reduces the problem to merging the
remaining sizes plus their sum. The heap reference takes O(n log n)
time and O(n) space. The baseline scans for each minimum in O(n²) time.
The full-size cases cover equal weights with a cost above the signed
32-bit range and zero-cost merges with one positive bundle.

### Relay Sustained Recovery

Find the longest contiguous report whose signed battery adjustments meet
an inclusive gain threshold. Only strict prefix minima can be earliest
qualifying starts. The reference scans ends backward and removes a start
once its farthest qualifying end is found or it can no longer precede
an end. It takes O(n) time and O(n) space. The baseline visits every
window in O(n²) time and O(1) extra space.

Data-only tests compare descending-length window enumeration with a
binary search over prefix minima on 2,000 seeded cases. Two 100,000-tick
benchmarks cover falling prefixes and repeated prefixes, each forcing
5,000,050,000 window visits in the baseline. The Python solutions and
proposed resource limits await isolated Judge0 validation.

### Relay Continuous Power

Choose a contiguous block to maximize the energy from holding its minimum
available power throughout. The reference tracks increasing power levels
and their earliest starts in a monotonic stack. Each reading is pushed and
popped at most once, giving O(n) time and O(n) space. The baseline checks
every block with a running minimum in O(n²) time and O(1) extra space.

Data-only tests compare window enumeration with runs at each candidate power
across 2,000 seeded logs and check both 100,000-tick benchmarks. The constant
and increasing benchmarks each require 5,000,050,000 baseline iterations.
The Python solutions and proposed limits await isolated Judge0 validation.

### Relay Calibration Windows

Count the nonempty windows whose signed total falls within an inclusive
tolerance of a target. The hard reference uses coordinate-compressed prefix
sums and a Fenwick tree in O(n log n) time and O(n) space. The baseline
enumerates all windows in O(n²) time and O(1) extra space.

The data-only tests check inclusive endpoints, repeated prefix sums, empty
input, and invariants over 2,000 seeded inputs. Two 100,000-tick benchmarks
cover identical and distinct prefix sums. Each requires 5,000,050,000 window
visits for the baseline. The draft awaits isolated Judge0 validation of both
Python solutions and the proposed 1-second CPU and 64-MiB memory limits.

### Relay Overnight Alerts

The relay repeats a daily schedule. For each tick, find the distance to the
first strictly higher level within the rest of one cycle, or return zero.
The reference scans twice with a monotonic stack in O(n) time and O(n)
space. The baseline searches individually from each tick in O(n²) time.

Fixtures cover empty schedules, ties, signed extremes and wraparound. Two
100,000-tick benchmarks use descending and all-equal schedules, forcing
over five billion baseline comparisons in each. Data-only tests check
fixture answers, rotation and translation invariants across 2,000 seeded
schedules, and both benchmark formulas. The Python solutions and proposed
resource limits still require isolated Judge0 validation.

### Relay Stable Captures

`drafts/relay-stable-captures.json` asks for the number of contiguous
captures that meet a minimum length and a maximum spread between signal
levels. The reference uses two monotonic deques to find the earliest valid
start for each end, then counts starts that meet the length requirement.
It takes O(n) time and O(n) space. The baseline grows each interval while
tracking its extrema and can take O(n²) time.

Fixtures cover empty input, exact length and spread boundaries, signed extremes,
duplicates and windows that must shrink by several positions. Two 100,000-tick
benchmarks use alternating extremes and two long constant runs, forcing over
five billion and 2.5 billion baseline iterations respectively. Node tests
enumerate small fixture answers, check properties on 2,000 seeded inputs and
verify both large answers from their structure.

The draft remains private pending isolated Judge0 validation of both solutions
and the proposed 1-second CPU and 64-MiB memory limits.

### Relay Cycle Intervals

`drafts/relay-cycle-intervals.json` is an original medium prefix-remainder
problem: count nonempty contiguous intervals whose signed sum is divisible
by a positive cycle length. Zero and negative multiples count. Equal prefix
remainders identify balanced intervals; seed the empty prefix and count before
inserting the current prefix. The reference uses O(n) expected time and O(n)
space. The baseline enumerates every interval in O(n^2) time and O(1) space.

The generator supplies 2,000 seeded signed inputs. Fixtures cover unit cycles,
negative sums, zeroes, missing intervals and signed bounds. Three 100,000-entry
benchmarks use zeroes, ones with no qualifying interval, and alternating signed
multiples. Each requires 5,000,050,000 baseline visits; two answers exceed 32 bits.
Data-only tests compare enumeration with a sorted prefix-residue pairing identity,
check reversal, negation and adding a cycle to each value, and verify large-case
formulas. They never execute Python or establish sandbox approval.

The proposed 1-second CPU and 64-MiB limits require isolated measurement. This
draft remains private and unpublished until full sandbox validation succeeds:

```sh
npm run problems -- validate problems/drafts/relay-cycle-intervals.json
npm run problems -- publish problems/drafts/relay-cycle-intervals.json
```

### Delayed Drop Pairs

`drafts/delayed-drop-pairs.json` is an original medium divide-and-conquer
problem: count earlier/later signal pairs whose drop strictly exceeds a
nonnegative tolerance. Equal-to-tolerance differences are excluded; sorting
the entire input before counting would lose the required time order.

The reference recursively counts within each time half, then counts crossing
pairs with a monotone pointer over the sorted halves before merging them.
This takes O(n log n) time and O(n) peak auxiliary space. The brute force
checks all n(n-1)/2 position pairs, taking O(n^2) time and O(1) space.
The seeded generator supplies 2,000 small cases. Fixtures cover ties, signed
boundaries, zero tolerance, exact thresholds and shared endpoints.

Three 100,000-tick benchmarks use descending, constant and split high/low
levels. Each requires 4,999,950,000 brute-force comparisons; the descending
and split answers exceed signed 32-bit range. Data-only tests enumerate
small answers, compare an independent ordered-prefix identity and check
translation invariance, tolerance monotonicity and large-case formulas.

Neither Python solution runs locally. The proposed 1-second CPU and 64-MiB
limits require isolated sandbox measurement. This private draft remains
unpublished until full validation succeeds:

```sh
npm run problems -- validate problems/drafts/delayed-drop-pairs.json
npm run problems -- publish problems/drafts/delayed-drop-pairs.json
```

These are private authoring inputs, outside the site's public assets. No draft is
approved for ranked play until the sandbox pipeline passes and publishes it.

### Signal Rise Debt

`drafts/signal-rise-debt.json` is an original medium monotonic-stack problem.
Each tick contributes its distance to the first strictly greater later signal,
or zero if none exists. Equal levels stay unresolved. The reference stores
unresolved indices in a nonincreasing stack: each index is pushed and popped
at most once, giving O(n) time and O(n) space. The O(n^2) brute force scans
forward independently for each tick and stops at its first greater level.

The seeded generator supplies 2,000 small cases with signed levels and ties.
Authored fixtures exercise first-versus-largest confusion, equal plateaus,
unresolved suffixes, singletons and boundary levels. Three 100,000-tick
benchmarks use descending levels, equal levels and a descending prefix with
one final maximum. Each requires 4,999,950,000 brute-force comparisons;
the final-rise answer also exceeds signed 32-bit range.

Data-only tests independently enumerate small answers and derive the large
answers from their structure. They do not execute either Python solution or
establish timeout behavior. The proposed 1-second CPU and 64-MiB limits need
measurement in the isolated sandbox. This draft remains private and unpublished:

```sh
npm run problems -- validate problems/drafts/signal-rise-debt.json
npm run problems -- publish problems/drafts/signal-rise-debt.json
```

### Relay Balance Window

`drafts/relay-balance-window.json` is an original medium prefix-sum problem. A
quadratic solution enumerates every consecutive window. The reference keeps the
earliest index of each prefix sum, giving O(n) time and O(n) space. Keeping the
earliest occurrence matters: later occurrences can hide a longer valid window.
Negative adjustments prevent a positive-only sliding window approach.

The seeded generator supplies 2,000 small comparisons in the existing pipeline.
Authored cases include absent windows, singletons, zero targets, repeated prefix
sums, negative targets and boundary values. Three 100,000-element benchmarks
exercise no-solution input, repeated prefixes and prefix sums beyond 32-bit range.
Each requires about five billion window visits from the supplied brute force.

Fixture tests check data shape, expected values and case coverage without executing
either Python solution. They do **not** establish Python correctness, CPU timeout
behavior or sandbox isolation. The proposed 1-second CPU and 64-MiB limits still
require measurement on the isolated deployment.

Once Judge0 connectivity is restored, run:

```sh
npm run problems -- validate problems/drafts/relay-balance-window.json
npm run problems -- publish problems/drafts/relay-balance-window.json
```

Both commands perform full sandbox validation; publication also requires Postgres.
Never publish through direct SQL or treat mocked runner results as approval.

### Channel Budget Windows

`drafts/channel-budget-windows.json` is an original medium sliding-window
problem: count nonempty contiguous intervals using at most a given number of
distinct channels. Duplicate readings consume one channel slot.

The reference maintains a frequency map and moves the left endpoint until the
budget holds, then counts every valid suffix ending at the right endpoint.
Each endpoint moves at most n times: O(n) expected time and O(n) space. The
O(n^2) brute force builds a set for each left endpoint and visits all right
endpoints, including invalid windows. Its lack of early termination deliberately
keeps all three benchmarks useful for timeout validation.

The generator supplies 2,000 seeded small arrays and budgets. Fixtures cover
singletons, repeated channels, signed boundary values, oversized budgets and
repeated shrinking. Three 100,000-element benchmarks use equal, unique and
three-channel cycling records; their expected totals follow closed-form counts.
The equal-channel answer exceeds signed 32-bit range. The supplied brute force
visits 5,000,050,000 windows per benchmark.

Data-only fixture tests independently enumerate small intervals and verify
reversal invariance, budget monotonicity and large-case formulas. Neither Python
solution runs locally. The proposed 1-second CPU and 64-MiB limits require
measurement in isolated Judge0; correctness and timeout approval remain pending.
The draft is private and unpublished. Once connectivity is restored, run:

```sh
npm run problems -- validate problems/drafts/channel-budget-windows.json
npm run problems -- publish problems/drafts/channel-budget-windows.json
```

### Spaced Beacon Pairs

`drafts/spaced-beacon-pairs.json` adds an original easy counting problem: count
pairs of equal channels separated by at least one tick. Positions, rather than
channel values, distinguish pairs; adjacent equal values are excluded.

The reference adds the channel two positions behind to an eligible frequency
map before counting each right endpoint: O(n) time and O(n) space. The brute
force visits every nonadjacent pair in O(n^2) time and O(1) extra space.
The seeded generator provides 2,000 small signed-channel inputs. Authored cases
cover singletons, adjacent duplicates, shared endpoints, zero and boundary values.
Three 100,000-tick benchmarks cover all-equal, alternating and all-distinct
channels, each requiring 4,999,850,001 brute-force comparisons. Dense answers
exceed signed 32-bit range.

Data-only fixture tests use an independent identity (all equal pairs minus equal
neighbors) and verify that identity against enumeration on generated small cases.
They do not execute or approve either Python implementation. The proposed
1-second CPU and 64-MiB limits require isolated sandbox measurement. This draft
is private and unpublished, pending full validation:

```sh
npm run problems -- validate problems/drafts/spaced-beacon-pairs.json
npm run problems -- publish problems/drafts/spaced-beacon-pairs.json
```

### Buffered Signal Gain

`drafts/buffered-signal-gain.json` is an original easy array/greedy problem:
maximize the signed gain between two ordered readings with at least one tick
between them. Exactly one pair is required, so decreasing records have negative
answers. Examples expose adjacent-pair, optional-selection and ordering errors.

The reference tracks the smallest eligible earlier reading in O(n) time and O(1)
space. The O(n^2) baseline enumerates all valid pairs. The generator supplies
2,000 seeded small signed arrays. Fixtures include mandatory losses, duplicates,
single valid pairs and both signed bounds. Three 100,000-reading benchmarks are
rising, falling and flat; their answers are 99,999, -2 and 0 respectively, and
each requires 4,999,850,001 baseline comparisons.

Data-only tests compare exhaustive enumeration with an independent reverse
suffix oracle, verify translation, positive scaling and reverse-negation
invariance, and check benchmark formulas. Neither Python solution executes on
the host. The proposed 1-second CPU and 64-MiB limits still require isolated
sandbox measurement; this private draft is unpublished and unapproved.

```sh
npm run problems -- validate problems/drafts/buffered-signal-gain.json
npm run problems -- publish problems/drafts/buffered-signal-gain.json
```

### Relay Cooldown Score

`drafts/relay-cooldown-score.json` is an original easy dynamic-programming
problem: maximize the sum of scores at nonneighboring ticks. Choosing nothing
is permitted, scores may be negative, and the record is a line rather than a
ring. Examples distinguish this rule from choosing the single largest score,
forcing a negative selection, or treating the endpoints as neighbors.

The reference tracks the best totals through the previous two prefixes in O(n)
time and O(1) extra space. The O(n^2) baseline stores the best score ending at
each tick and scans all compatible earlier endpoints, including on negative
records. Its three 100,000-tick benchmarks each require 4,999,850,001 predecessor
comparisons. All-positive and alternating-sign records earn 50,000,000,000;
all-negative records earn zero. The proposed 1-second CPU and 64-MiB limits
still need isolated sandbox measurement.

The seeded generator supplies 2,000 small signed records. Data-only fixture
tests compare exhaustive choices to an independent idle/active state oracle,
check reversal and positive scaling, and verify benchmark formulas. These tests
do not run either Python solution or establish sandbox approval. The draft
remains private and unpublished. Once isolated Judge0 is available, run:

```sh
npm run problems -- validate problems/drafts/relay-cooldown-score.json
npm run problems -- publish problems/drafts/relay-cooldown-score.json
```

### Beacon Horizon Wait

`drafts/beacon-horizon-wait.json` adds an original medium monotonic-stack
problem: sum distances to each beacon's first strictly taller beacon on its
right. Equal heights do not qualify and missing successors contribute zero.

The reference resolves pending indices with a decreasing stack in O(n) time
and O(n) space. The quadratic baseline scans forward until a taller beacon is
found. Three 100,000-element benchmarks (flat, descending, and a flat prefix
with one taller final beacon) each require 4,999,950,000 baseline comparisons.
The final case's answer exceeds signed 32-bit range.

The seeded generator supplies 2,000 small inputs. Data-only fixture tests
compare enumeration to an independent reverse successor-jump oracle, check
strictly increasing height transformations, and verify full-size formulas.
These checks do not execute either Python solution. The proposed 1-second CPU
and 64-MiB limits need isolated Judge0 measurement. The draft is private,
unpublished and unapproved. Once sandbox connectivity is restored, run:

```sh
npm run problems -- validate problems/drafts/beacon-horizon-wait.json
npm run problems -- publish problems/drafts/beacon-horizon-wait.json
```

### Relay Balanced Cuts

`drafts/relay-balanced-cuts.json` is an original easy prefix-sum problem:
count internal gaps whose nonempty left and right portions have equal signed
sums. Entries are never removed. Zero totals and repeated qualifying gaps count;
a singleton has no legal cut.

The reference computes the total and scans internal prefix sums in O(n) time
and O(1) extra space. A cut qualifies exactly when twice its prefix equals the
total. The O(n^2) baseline resums both portions at each gap, performing
9,999,900,000 additions for each 100,000-entry benchmark. All-zero, constant
positive and alternating-sign records have respectively 99,999, 1 and 49,999
balanced cuts. The constant case also catches narrow intermediate sums.

The generator supplies 2,000 seeded signed small cases. Data-only tests compare
explicit left/right sums with a signed-balance walk, check reversal and nonzero
scaling invariants, and verify fixture and benchmark answers. They never execute
draft Python. The proposed 1-second CPU and 64-MiB limits need isolated sandbox
calibration. This draft remains private, unpublished and unapproved. Run:

```sh
npm run problems -- validate problems/drafts/relay-balanced-cuts.json
npm run problems -- publish problems/drafts/relay-balanced-cuts.json
```

### Relay Floor Repair

`drafts/relay-floor-repair.json` is an original easy greedy/prefix-maximum
problem: increase signed log levels until they are nondecreasing, minimizing
unit increments. Equal neighbors are allowed; decreases and reordering are not.
Every repaired entry must be at least the original prefix maximum. Choosing
exactly that maximum attains this lower bound, proving the greedy solution.
The reference carries that maximum in O(n) time and O(1) space. The quadratic
baseline scans each prefix, performing 5,000,050,000 iterations per full-size
benchmark. Constant, descending and alternating-extreme fixtures have costs
0, 4,999,950,000 and 100,000,000,000, respectively.

Data-only tests compare prefix enumeration with unit-by-unit repairs on 2,000
seeded small cases, check translation, positive scaling and sorted-input
invariants, and verify full-size formulas. No authored Python executes locally.
The proposed 1-second CPU and 64-MiB limits need isolated Judge0 calibration,
reference/baseline agreement and baseline timeouts. This draft remains private,
unpublished and unapproved for ranked play. Run:

```sh
npm run problems -- validate problems/drafts/relay-floor-repair.json
npm run problems -- publish problems/drafts/relay-floor-repair.json
```

### Relay Parity Streak

`drafts/relay-parity-streak.json` is an original easy array/dynamic-programming
problem: find the longest contiguous section with alternating even and odd
levels. Negative integers and zero are supported; singleton streaks are valid.

The reference tracks the longest valid suffix: extend it on a parity change,
otherwise reset to one. Every valid section ends at some index, so the maximum
of these suffix lengths is optimal. This takes O(n) time and O(1) extra space.
The baseline extends a fresh streak from every start, taking quadratic time on
alternating input. Two fully alternating 100,000-entry benchmarks return
100,000; a central parity break returns 50,000 and still forces billions of
baseline comparisons. The seeded generator provides 2,000 small cases.

Data-only tests compare exhaustive section checks with independent boundary
partitioning and verify reversal, negation, parity flipping, odd scaling and
duplicate-append invariants. Python is never executed locally. Proposed
1-second CPU and 64-MiB limits require isolated sandbox calibration, Python
reference/baseline agreement and three baseline timeouts per benchmark.
This draft remains private, unpublished and unapproved. Validate with:

```sh
npm run problems -- validate problems/drafts/relay-parity-streak.json
```

### Relay Prefix Diversity

`drafts/relay-prefix-diversity.json` is an original easy array/hash-set problem:
sum the number of distinct channel IDs in every nonempty prefix of a log.
Repeated, zero and negative IDs are ordinary values; order matters.

The reference maintains a set and accumulates its size in O(n) expected time
and O(n) space. The quadratic baseline reconstructs each prefix set, requiring
5,000,050,000 insertions on each 100,000-entry benchmark. Constant, all-distinct
and alternating logs have answers 100,000, 5,000,050,000 and 199,999 respectively.
The distinct benchmark catches answers exceeding signed 32-bit range.

The generator supplies 2,000 seeded small cases. Data-only tests compare prefix
enumeration with independent first-occurrence contributions: an ID first seen
at zero-based index i contributes n-i. Tests also check injective renaming,
appending an existing ID, fixture answers and full-size formulas. No draft
Python executes locally. Proposed 1-second CPU and 64-MiB limits need isolated
Judge0 calibration, reference/brute-force agreement and baseline timeouts.
This draft remains private, unpublished and unapproved. Run:

```sh
npm run problems -- validate problems/drafts/relay-prefix-diversity.json
npm run problems -- publish problems/drafts/relay-prefix-diversity.json
```

### Relay Load Capacity

`drafts/relay-load-capacity.json` is an original medium binary-search/greedy
problem: minimize a fixed processing capacity while splitting an ordered log
of positive loads into at most the allowed number of contiguous rounds.
Loads cannot be split, and unused rounds are allowed.

For a fixed capacity, greedily filling each round uses the fewest rounds:
no valid first round can end later than the greedy first round; applying the
same argument to each remaining suffix proves the bound. Feasibility is
monotone in capacity, so binary search between the largest load and the total
finds the minimum in O(n log(sum(loads))) time and O(1) auxiliary space.
The baseline scans every integer capacity from the largest load upward.

Three 100,000-entry benchmarks cover constant loads with one/two rounds and
alternating large/small loads with one round. Answers are 100 billion,
50 billion and 50 billion, testing integer range and forcing billions of
baseline capacity candidates. A seeded generator supplies 2,000 small cases.
Data-only tests use independent partition DP to check fixtures, exact greedy
feasibility boundaries, reversal/scaling, extra-round monotonicity and endpoint
formulas. No authored Python executes locally. Proposed 2-second CPU and
64-MiB limits require isolated sandbox calibration, reference/baseline agreement
and three baseline timeouts per benchmark. The draft remains private,
unpublished and unapproved. Run:

```sh
npm run problems -- validate problems/drafts/relay-load-capacity.json
```

### Relay Order Conflicts

`drafts/relay-order-conflicts.json` is an original medium sorting problem:
count strictly decreasing pairs of priority levels in arrival order. Equal
levels do not conflict; negative levels and nonadjacent pairs are supported.

The reference recursively sorts each half and counts cross-half conflicts
while merging. When a right value precedes the remaining left values, all
mid-left of those values conflict with it. Taking the left value first on
equality excludes equal pairs. Every pair belongs to exactly one recursive
split, giving O(n log n) time and O(n) auxiliary space. The baseline examines
all n(n-1)/2 pairs even on sorted or constant input.

Three 100,000-entry benchmarks cover descending, ascending and constant logs,
with answers 4,999,950,000, zero and zero. The generator supplies 2,000 seeded
small cases. Data-only tests compare pair enumeration with insertion ranks,
check increasing relabeling, append/prepend boundaries, and verify that reversal
or negation complements the answer among unequal pairs. No authored Python
executes locally. Proposed 1-second CPU and 64-MiB limits require isolated
sandbox calibration, reference/baseline agreement and three baseline timeouts
per benchmark. This draft remains private, unpublished and unapproved. Run:

```sh
npm run problems -- validate problems/drafts/relay-order-conflicts.json
```

### Relay Missing Slot

`drafts/relay-missing-slot.json` is an original easy hash-set problem: find
the smallest missing positive slot label, ignoring duplicate and diagnostic
(nonpositive) labels. Empty logs return 1. Among n entries at least one of
1 through n+1 is absent. The reference builds a set and checks successive
labels in O(n) expected time and O(n) space. The baseline repeats linear
list membership scans, requiring O(n squared) time on occupied prefixes.

Three 100,000-entry benchmarks use ascending and descending complete prefixes
and a 50,000-label prefix padded with zeroes. Answers are 100001, 100001
and 50001; baseline scans require over a billion comparisons in every case.
The seeded generator supplies 2,000 small cases including empty arrays,
duplicates and diagnostic labels. Data-only tests compare sorted-gap and
linear-scan oracles and verify order/duplicate invariance and gap filling.
No authored Python executes locally. Proposed 1-second CPU and 64-MiB limits
require isolated sandbox calibration, solution agreement and three baseline
timeouts per benchmark. This draft is private, unpublished and unapproved.

```sh
npm run problems -- validate problems/drafts/relay-missing-slot.json
```

### Relay Target Bursts

`drafts/relay-target-bursts.json` is an original medium prefix-sum counting
problem. Count nonempty contiguous spans with a specified signed energy total.
Negative entries prevent a monotonic sliding window. The reference counts prior
prefix sums equal to the current prefix minus the target; seed prefix zero once
to include spans starting at index zero. Query before inserting the current
prefix to exclude empty spans when the target is zero. Expected time is O(n),
space O(n). The baseline enumerates every span in O(n squared) time.

Three 100,000-entry benchmarks use zeroes, ones and alternating signs. Answers
are 5,000,050,000, 50,001 and 2,500,000,000. Every baseline performs
5,000,050,000 inner iterations; counts require more than signed 32-bit storage.
Tests compare direct span enumeration with ordered prefix-position pairs on
2,000 deterministic small inputs, check reversal and sign symmetry, and certify
large answers using closed forms. No authored Python executes on the host.
Proposed 1-second CPU and 64-MiB limits require isolated sandbox calibration,
solution agreement and three baseline timeouts per benchmark. The draft remains
private, unpublished and unapproved.

```sh
npm run problems -- validate problems/drafts/relay-target-bursts.json
```

### Relay Unique Span

`drafts/relay-unique-span.json` is an original medium sliding-window problem:
find the longest contiguous packet span with distinct channel labels. Negative
labels and zero are ordinary channels; an empty log returns zero. The reference
tracks each label's latest index and moves the left boundary only forward.
Each right endpoint therefore contributes its longest valid suffix, yielding
O(n) expected time and O(n) space. Taking max with the existing boundary is
necessary when a repeated channel last appeared outside the current window.
The baseline starts a fresh set at every position and extends until a repeat,
requiring O(n squared) work on long distinct runs.

Three 100,000-entry benchmarks cover ascending distinct labels, descending
distinct labels and two copies of a 50,000-label cycle. Answers are 100000,
100000 and 50000. Each requires over a billion baseline inner iterations.
The deterministic generator supplies 2,000 small inputs. Data-only tests use
independent contiguous-span enumeration and a shrinking queue, plus reversal,
label-renaming and extension properties. Large answers are certified by a
matching distinct-label upper bound and a contiguous witness.

No authored Python runs on the host. Proposed 1-second CPU and 64-MiB limits
require isolated sandbox calibration, solution agreement and three baseline
timeouts per benchmark. This draft remains private, unpublished and unapproved.

```sh
npm run problems -- validate problems/drafts/relay-unique-span.json
```

### Relay Channel Chain

`drafts/relay-channel-chain.json` is an original medium hash-set problem: find
how many distinct consecutive integer channel labels form the longest chain.
Arrival order and duplicate labels do not matter; negative labels and zero are
ordinary channels. Empty logs return zero.

The reference only walks forward from labels with no predecessor. Each label
belongs to one chain and is visited once by a walk, so expected time is O(n)
and space O(n). Skipping non-start labels is essential: the baseline walks from
every distinct label and takes O(n squared) on consecutive inputs.

Three 100,000-entry benchmarks cover ascending nonnegative labels, descending
nonpositive labels and two 50,000-label chains separated by one missing label.
Answers are 100000, 100000 and 50000. The baseline performs 5,000,050,000,
5,000,050,000 and 2,500,050,000 successful membership iterations respectively.
Data-only tests compare sorted adjacency with independent start enumeration on
2,000 deterministic small inputs, verify reversal, duplication, translation and
sign symmetry, and certify benchmark structure and answers.

No authored Python runs on the host. Proposed 1-second CPU and 64-MiB limits
require isolated sandbox calibration, solution agreement and three baseline
timeouts per benchmark. This draft remains private, unpublished and unapproved.

```sh
npm run problems -- validate problems/drafts/relay-channel-chain.json
```

## Relay Basin Storage (draft 20)

Original medium array/two-pointer problem about coolant held between unit-width
dividers. Empty, short, flat and monotone trays store zero; unequal boundaries
and interior peaks determine local depths. Answers can exceed 32-bit integers.

The reference processes the side with the smaller known boundary maximum.
The opposite known maximum bounds that side, so any depth committed there is
final; a new taller divider contributes zero. Each step consumes one column,
giving O(n) time and O(1) extra space. The baseline scans both sides at every
column, performing n(n+1) inner visits regardless of the tray shape.

Three 100,000-column benchmarks cover a deep enclosed basin (99,998,000,000),
alternating tall dividers and zeroes (49,999,000,000; the final zero drains),
and a rising tray (0). Each requires 10,000,100,000 baseline visits. Data-only
tests compare prefix/suffix maxima with horizontal layer counting on 2,000
seeded trays and verify reversal, translation, scaling and zero padding.

No authored Python executes on the host. Proposed 1-second CPU and 64-MiB
limits require sandbox calibration, solution agreement and three baseline
timeouts for every benchmark. This draft is private, unpublished and unapproved.

Validate with: npm run problems -- validate problems/drafts/relay-basin-storage.json

### Relay Paired Recharge

`drafts/relay-paired-recharge.json` asks for the shortest nonempty even-length
block of signed charge readings that reaches a target. The reference keeps an
increasing deque of prefix sums for each index parity. A later prefix with a
smaller or equal sum dominates an earlier one of the same parity. Once a start
qualifies, using it again can only produce a longer block. Each prefix enters
and leaves its deque at most once, giving O(n) time and O(n) extra space.

The quadratic baseline visits even-length blocks from each start and stops
at its first qualifying block. The two 100,000-reading benchmarks require
2.5 billion candidate visits each. The constant series reaches 10 billion only
as a full block, and every even block of the alternating series sums to zero.
Data-only fixture tests also compare the deque scan with exhaustive enumeration
on 2,000 seeded inputs. The proposed 2-second CPU and 64-MiB limits still
require isolated Judge0 validation.

Validate with: npm run problems -- validate problems/drafts/relay-paired-recharge.json
