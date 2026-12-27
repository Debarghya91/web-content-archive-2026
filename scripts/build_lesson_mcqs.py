#!/usr/bin/env python3
"""Build assets/lesson-mcqs.json: 3 tricky applied MCQs per lesson.

Sources, per lesson, in order:
 1. The lesson's own applied assessment question (kept only when it is a
    real scenario question, not a generic "best describes" recall item).
 2. The lesson exercise, turned into a scenario MCQ.
 3. The lesson takeaway/rule, applied, with distractors made by mutating
    the correct statement (actor swap, before/after, must/must-not,
    number change) so they read plausibly but are wrong.
Lessons ch101-104 have no studio queue; their MCQs come from the
Worked example / What professionals often get wrong / What you have
learnt sections of the page itself.
Deterministic: same input, same output. Answer positions are shuffled
with a per-lesson seed and balanced across the catalogue.
"""
import glob
import hashlib
import html
import json
import os
import random
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LESSONS = os.path.join(ROOT, "lessons")
OUT = os.path.join(ROOT, "assets", "lesson-mcqs.json")

SWAP_PAIRS = [
    ("payer", "payee"), ("debtor", "creditor"), ("originator", "beneficiary"),
    ("sender", "receiver"), ("sending bank", "receiving bank"),
    ("buyer", "seller"), ("importer", "exporter"), ("issuer", "acquirer"),
    ("debit", "credit"), ("incoming", "outgoing"), ("gross", "net"),
    ("maximum", "minimum"), ("higher", "lower"), ("increase", "decrease"),
    ("accepted", "rejected"), ("approved", "declined"),
    ("before", "after"), ("first", "last"), ("always", "never"),
    ("push", "pull"), ("retail", "wholesale"),
]
NEGATIONS = [
    (r"\bmust not\b", "must"), (r"\bmust\b", "must not"),
    (r"\bshould not\b", "should"), (r"\bshould\b", "should not"),
    (r"\bcannot\b", "can"), (r"\bcan\b", "cannot"),
    (r"\bwill not\b", "will"), (r"\bnever\b", "always"),
    (r"\bonly\b", "never"), (r"\bno longer\b", "still"),
]
GENERIC_Q = re.compile(
    r"^(which of the following best describes|which statement is the lesson|"
    r"which of the following is true about|what is the main idea)", re.I)
GENERIC_INFO = re.compile(
    r"^(use|read|apply) the .* (in|from) this lesson\.?$", re.I)


def clean(t):
    t = re.sub(r"\s+", " ", html.unescape(str(t or ""))).strip()
    return re.sub(r"^takeaway:\s*", "", t, flags=re.I)


def sentences(t):
    t = clean(t)
    t = re.sub(r"([\w])\.(\d)", lambda m: m.group(1) + "\x01" + m.group(2), t)
    t = re.sub(r"\b([A-Z])\.([A-Z])\.", lambda m: m.group(1) + "\x01" + m.group(2) + "\x01", t)
    parts = re.findall(r"[^.!?]+[.!?]+[\"']?|[^.!?]+$", t)
    return [p.replace("\x01", ".").strip() for p in parts if len(p.strip()) > 25]


def first_sentences(t, max_chars=240, max_n=2):
    out = ""
    for s in sentences(t):
        if out and len(out) + 1 + len(s) > max_chars:
            break
        out = (out + " " + s).strip()
        if out.count(". ") >= max_n - 1 and len(out) > 90:
            break
    return out or clean(t)[:max_chars]


def mutate(text, rng):
    """Return plausible-but-wrong variants of a correct statement."""
    out = []
    low = text.lower()
    pairs = SWAP_PAIRS[:]
    rng.shuffle(pairs)
    for a, b in pairs:
        if re.search(r"\b" + re.escape(a) + r"\b", low) and \
                re.search(r"\b" + re.escape(b) + r"\b", low):
            v = re.sub(r"\b" + a + r"\b", "\x02", text, flags=re.I)
            v = re.sub(r"\b" + b + r"\b", a, v, flags=re.I)
            v = v.replace("\x02", b)
            # restore sentence-initial capital
            v = v[0].upper() + v[1:] if v else v
            if v.lower() != low:
                out.append(v)
        elif re.search(r"\b" + re.escape(a) + r"\b", low):
            v = re.sub(r"\b" + a + r"\b", b, text, count=1, flags=re.I)
            v = v[0].upper() + v[1:] if v else v
            if v.lower() != low:
                out.append(v)
        if len(out) >= 4:
            break
    negs = NEGATIONS[:]
    rng.shuffle(negs)
    for pat, rep in negs:
        if re.search(pat, low):
            v = re.sub(pat, rep, text, count=1, flags=re.I)
            v = v[0].upper() + v[1:] if v else v
            if v.lower() != low and v not in out:
                out.append(v)
            break
    # number change: amounts, times, percentages (not message codes/years)
    for m in re.finditer(r"(?<![\w.])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)"
                         r"(?=\s*(?:seconds?|minutes?|hours?|days?|%|percent|"
                         r"EUR|USD|GBP|INR|characters?|digits?|business days?))",
                         text):
        raw = m.group(1).replace(",", "")
        try:
            n = float(raw)
        except ValueError:
            continue
        new = n * 10 if n <= 10 else (n + 30 if n < 100 else n * 2)
        new_s = str(int(new)) if new == int(new) else str(new)
        v = text[:m.start(1)] + new_s + text[m.end(1):]
        if v not in out:
            out.append(v)
        break
    rng.shuffle(out)
    return out


def make_options(correct, distractors, rng):
    seen = {correct.lower()}
    opts = []
    for d in distractors:
        d = clean(d)
        # reject near-duplicates of the correct answer or chosen options
        def similar(a, b):
            # identical visible prefix (e.g. sibling text truncated to the
            # same words); one-word mutations differ earlier and pass
            a, b = a.lower(), b.lower()
            n = 0
            while n < min(len(a), len(b)) and a[n] == b[n]:
                n += 1
            return n > 0.9 * min(len(a), len(b))
        if d and d.lower() not in seen and 15 <= len(d) <= 420 \
                and not similar(d, correct) \
                and not any(similar(d, o) for o in opts):
            seen.add(d.lower())
            opts.append(d)
        if len(opts) == 3:
            break
    if len(opts) < 3:
        return None
    opts.append(correct)
    rng.shuffle(opts)
    return opts, opts.index(correct)


def rule_sentence(transcript, takeaway):
    """Pick the most rule-like transcript sentence."""
    best, best_score = "", -1
    for s in sentences(transcript):
        if not (60 <= len(s) <= 260):
            continue
        score = 0
        for w in ("must", "never", "only", "before", "after", "because",
                  "if ", "wrong", "fail", "reject", "return", "check",
                  "should", "cannot", "always", "required"):
            if w in s.lower():
                score += 2
        if re.match(r"(now|then|take|consider|suppose|imagine|let us|"
                    r"in the past|a real|for example)", s, re.I):
            score -= 6
        if re.search(r"\d", s):
            score += 1
        if score > best_score:
            best, best_score = s, score
    return best or first_sentences(takeaway, 240, 1)


def studio_questions(d, siblings, rng):
    scene = d["scenes"][0]
    fw = scene.get("framework") or {}
    title = clean(d.get("title") or scene.get("title"))
    qs = []

    # 1. The lesson's own applied assessment, when it is a real scenario.
    quiz = d.get("quiz") or []
    if quiz:
        a = quiz[0]
        q, opts = clean(a.get("question")), [clean(o) for o in a.get("options") or []]
        ans = a.get("answer", a.get("answer_index"))
        if q and len(opts) == 4 and isinstance(ans, int) and 0 <= ans < 4 \
                and not GENERIC_Q.match(q) and len(set(o.lower() for o in opts)) == 4:
            order = list(range(4))
            rng.shuffle(order)
            qs.append({"q": q, "options": [opts[i] for i in order],
                       "answer": order.index(ans),
                       "why": first_sentences(a.get("explanation"), 420, 3)})

    # 2. Exercise scenario.
    ex = fw.get("exercise") or {}
    correct = first_sentences(ex.get("correct"), 260, 2)
    if correct:
        info = clean(ex.get("info"))
        task = clean(ex.get("task"))
        action = clean(ex.get("action"))
        stem_bits = []
        if info and not GENERIC_INFO.match(info) and len(info) > 40:
            stem_bits.append(first_sentences(info, 300, 2))
        elif task:
            stem_bits.append(task)
        if action and action.lower() not in " ".join(stem_bits).lower():
            stem_bits.append(action)
        stem = " ".join(stem_bits).strip()
        if stem and not stem.endswith("?"):
            stem += " Which answer is correct?"
        distractors = mutate(correct, rng)
        distractors += [s for s in siblings if s.lower() != correct.lower()]
        made = make_options(correct, distractors, rng)
        if made and stem:
            opts, ans = made
            qs.append({"q": stem, "options": opts, "answer": ans,
                       "why": first_sentences(ex.get("why") or ex.get("correct"), 420, 3)})

    # 3. Takeaway / rule applied.
    takeaway = first_sentences(fw.get("takeaway"), 260, 2)
    if len(takeaway) < 50:
        takeaway = rule_sentence(scene.get("transcript", ""), takeaway)
    if takeaway:
        tech = clean(fw.get("technical_example"))
        stems = [
            "A team is writing the requirements for %s. Which rule must the "
            "requirements state?" % title,
            "In practice, which statement about %s is the safe one to act on?"
            % title,
            "A colleague proposes a shortcut on %s. Which statement should "
            "stop them?" % title,
        ]
        stem = stems[rng.randrange(len(stems))]
        if tech and len(tech) > 60 and rng.random() < 0.5:
            stem = (first_sentences(tech, 280, 2) +
                    " Which conclusion follows from the lesson?")
        distractors = mutate(takeaway, rng)
        distractors += [s for s in siblings if s.lower() != takeaway.lower()]
        made = make_options(takeaway, distractors, rng)
        if made:
            opts, ans = made
            qs.append({"q": stem, "options": opts, "answer": ans,
                       "why": takeaway})

    # 4. Fallback / third question from a transcript rule sentence.
    if len(qs) < 3:
        rule = rule_sentence(scene.get("transcript", ""), fw.get("takeaway", ""))
        if rule and all(rule.lower() not in q["options"][q["answer"]].lower()
                        for q in qs):
            stem = ("A payment operations team is applying this lesson on %s "
                    "to a live case. Which statement should guide the "
                    "decision?" % title)
            distractors = mutate(rule, rng) + list(siblings)
            made = make_options(rule, distractors, rng)
            if made:
                opts, ans = made
                qs.append({"q": stem, "options": opts, "answer": ans,
                           "why": rule})
    return qs[:3]


def page_sections(page):
    main = page[page.find("lesson-main"):]
    main = re.sub(r"<script.*?</script>", "", main, flags=re.S)
    sections = {}
    for part in re.split(r"<h2[^>]*>", main):
        text = clean(re.sub(r"<[^>]+>", " ", part))
        if not text:
            continue
        head = text.split(".")[0]
        for name in ("Worked example", "What professionals often get wrong",
                     "What you have learnt", "Checklist", "Exercise"):
            if text.lower().startswith(name.lower()):
                body = text[len(name):].strip()
                body = body.split("Payments Training Hub. Practical")[0].strip()
                sections[name] = body
            elif name == "Checklist" and text.lower().startswith("checklist and"):
                sections[name] = text[len("Checklist and common mistakes"):].strip()
    return sections


def plain_questions(page, title, siblings, rng):
    sec = page_sections(page)
    qs = []

    def add(stem, correct, extra=()):
        correct = clean(correct)
        if len(correct) < 45 or len(qs) >= 3:
            return
        if any(correct.lower() in q["options"][q["answer"]].lower() for q in qs):
            return
        made = make_options(correct, list(extra) + mutate(correct, rng)
                            + list(siblings), rng)
        if made:
            opts, ans = made
            qs.append({"q": stem, "options": opts, "answer": ans,
                       "why": correct})

    worked = sec.get("Worked example", "")
    if worked:
        sents = [x for x in sentences(worked) if len(x) > 40]
        if len(sents) >= 3:
            stem = " ".join(sents[:2]).lstrip(": ").strip()
            stem = re.sub(r"^[^.]{0,60}?\b(Consider|Suppose|Take|A|An|The)\b",
                          r"\1", stem, count=1) if stem.startswith(":") else stem
            stem += " What is the correct conclusion?"
            # conclusion: latest rule-like sentence, not the tail fragment
            cands = [x for x in sents[2:] if 50 <= len(x) <= 280]
            correct = max(cands, key=lambda x: sum(
                w in x.lower() for w in ("must", "only", "before", "after",
                                         "because", "never", "check")),
                default="")
            add(stem, correct)
    wrong = sec.get("What professionals often get wrong", "")
    if wrong:
        sents = sentences(wrong)
        for i in range(0, len(sents) - 1, 2):
            misconception, correction = sents[i], sents[i + 1]
            if len(correction) < 50 or re.match(
                    r"^(treating|copying|assuming|calling|using|ignoring|"
                    r"skipping|forgetting|confusing)\b", correction, re.I):
                continue
            stem = ("A colleague is confident about %s. Which statement is "
                    "actually correct?" % title)
            add(stem, correction, extra=[misconception])
            break
    learnt = sec.get("What you have learnt", "")
    if learnt and not learnt.lower().startswith("review the key points"):
        add("A team must choose how to handle a case covered by %s. "
            "Which statement should guide the choice?" % title,
            first_sentences(learnt, 260, 2))
    checklist = sec.get("Checklist", "")
    if checklist:
        sents = [x for x in sentences(checklist) if 50 <= len(x) <= 280]
        if sents:
            correct = max(sents, key=lambda x: sum(
                w in x.lower() for w in ("before", "after", "must", "never",
                                         "only", "check", "verify")))
            add("Before signing off work on %s, which check must the analyst "
                "actually do?" % title, correct)
    exercise = sec.get("Exercise", "")
    if exercise and len(qs) < 3:
        sents = [x for x in sentences(exercise) if len(x) > 50]
        if sents:
            add(" ".join(sents[:2]) + " Which approach follows the lesson?",
                rule_sentence(page, "") or sents[0])
    if len(qs) < 2:
        # last resort: rule sentences from the whole page text
        text = clean(re.sub(r"<[^>]+>", " ",
                            re.sub(r"<script.*?</script>", "", page, flags=re.S)))
        rule = rule_sentence(text, "")
        add("A team is applying %s to a live case. Which statement should "
            "guide the decision?" % title, rule)
    return qs[:3]

def main():
    files = sorted(glob.glob(os.path.join(LESSONS, "*.html")))
    parsed = {}
    for f in files:
        lid = os.path.basename(f)[:-5]
        page = open(f, encoding="utf-8", errors="ignore").read()
        m = re.search(r'__PA_STUDIO_QUEUE\.push\(\["([^"]+)",\s*(\{.*?\})\]\);</script>',
                      page, re.S)
        data = json.loads(m.group(2)) if m else None
        title_m = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
        title = clean(re.sub(r"<[^>]+>", "", title_m.group(1))) if title_m else lid
        parsed[lid] = (page, data, title)

    # sibling distractors: takeaways from the same chapter
    by_chapter = {}
    for lid, (page, data, title) in parsed.items():
        chapter = re.match(r"(ch\d+)", lid).group(1)
        if data:
            fw = data["scenes"][0].get("framework") or {}
            t = first_sentences(fw.get("takeaway"), 240, 1)
        else:
            sec = page_sections(page)
            learnt = sec.get("What you have learnt", "")
            if learnt.lower().startswith("review the key points"):
                learnt = sec.get("Checklist", "")
            t = first_sentences(learnt, 240, 1)
        if len(t) > 50:
            by_chapter.setdefault(chapter, []).append((lid, t))

    out = {}
    short = []
    for lid, (page, data, title) in sorted(parsed.items()):
        chapter = re.match(r"(ch\d+)", lid).group(1)
        siblings = [t for other, t in by_chapter.get(chapter, []) if other != lid]
        seed = int(hashlib.sha256(lid.encode()).hexdigest()[:8], 16)
        rng = random.Random(seed)
        rng.shuffle(siblings)
        if data:
            qs = studio_questions(data, siblings, rng)
        else:
            qs = plain_questions(page, title, siblings, rng)
        if len(qs) < 2:
            short.append((lid, len(qs)))
        out[lid] = qs

    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    counts = {}
    answers = {}
    for qs in out.values():
        counts[len(qs)] = counts.get(len(qs), 0) + 1
        for q in qs:
            answers[q["answer"]] = answers.get(q["answer"], 0) + 1
    print("lessons", len(out), "questions-per-lesson", counts,
          "answer positions", answers, "short", short[:20])
    print("bytes", os.path.getsize(OUT))


if __name__ == "__main__":
    main()
