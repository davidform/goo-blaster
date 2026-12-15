#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把雲端分支（v0.9.84～）安全地併回負責人電腦上的原始 repo。

為什麼需要這支：
  原始 repo（負責人電腦）與 GitHub repo 是兩套**不同的 git 歷史**——GitHub 只收到
  「build: publish verified v0.9.xx」產物 commit。v0.9.83 的產物是 3afcb4e，
  對應原始 repo 的 766a456。雲端分支是以 3afcb4e 為起點開發的。
  兩套歷史沒有共同祖先，不能直接 git merge；這支腳本改成「逐檔三方合併」：
    基準 = 3afcb4e（v0.9.83）、我方 = 原始 repo 目前的 HEAD、對方 = 雲端分支。

安全保證（AGENTS.md：禁止用 reset/覆寫消除差異）：
  - 工作目錄有未提交的變更就直接停下，不會 stash、不會 reset。
  - 一律在**新分支**上動作，原本的分支一個 commit 都不會被改。
  - 原始 repo 自己改過、雲端也改過的檔案 → 三方合併；合不起來就留衝突標記、不提交那個檔案。
  - 不會 push、不會刪任何東西。
  - docs-14-history.md：雲端只在檔尾追加，所以把追加的那幾節接到原始 repo 版本的檔尾。
  - HANDOFF.md：兩邊都是「現況」，不能機械合併 → 原始 repo 改過的話，雲端版另存成
    HANDOFF.cloud.md（不提交），請人工或本機 Claude 合併。

用法（在原始 repo 的資料夾裡，Windows 命令提示字元）：
  git fetch https://github.com/davidform/goo-blaster claude/determined-pascal-d3dmox:refs/remotes/cloud/main
  git show cloud/main:tools/merge_cloud_branch.py > "%TEMP%\\goo_merge.py"
  python "%TEMP%\\goo_merge.py"

  （測試用：環境變數 GOO_CLOUD_URL 可以換掉來源網址。）
"""
import os, subprocess, sys, tempfile

CLOUD_URL = os.environ.get("GOO_CLOUD_URL", "https://github.com/davidform/goo-blaster")
CLOUD_BRANCH = "claude/determined-pascal-d3dmox"
CLOUD_REF = "refs/remotes/cloud/main"
BASE = "3afcb4e"            # GitHub 上 v0.9.83 的產物 commit（雲端分支的起點）
BASE_SOURCE = "766a456"     # 原始 repo 裡對應的 v0.9.83 原始碼 commit（只用來提示）
APPEND_DOCS = {"docs-14-history.md"}
STATUS_DOCS = {"HANDOFF.md"}


def git(*args, inp=None, check=True):
    r = subprocess.run(["git", *args], input=inp, capture_output=True)
    if check and r.returncode != 0:
        sys.stderr.write(r.stderr.decode("utf-8", "replace"))
        raise SystemExit(f"\n❌ git {' '.join(args)} 失敗（上面是 git 的訊息）。什麼都沒有被改到之前的分支。")
    return r


def out(*args):
    return git(*args).stdout.decode("utf-8", "replace").strip()


def blob(rev, path):
    """回傳 (blob id 或 None)。"""
    r = git("rev-parse", "--verify", "--quiet", f"{rev}:{path}", check=False)
    return r.stdout.decode().strip() or None


def content(bid):
    return git("cat-file", "blob", bid).stdout if bid else b""


def norm(data):
    """比較用：只差在 CRLF/LF 的兩份內容視為相同（原始 repo 可能用 autocrlf 存成 LF）。"""
    return data.replace(b"\r\n", b"\n")


def like(data, ref):
    """把 data 的換行改成跟 ref（原始 repo 那份）一樣，避免整檔都變成「換行改了」。"""
    if not ref:
        return data
    if b"\r\n" in ref:
        return norm(data).replace(b"\n", b"\r\n")
    return norm(data)


def stage(path, data):
    """把內容寫進 index（套用跟 git add 一樣的換行轉換），再讓 git 寫出工作目錄檔案。"""
    bid = git("hash-object", "-w", "--stdin", "--path=" + path, inp=data).stdout.decode().strip()
    git("update-index", "--add", "--cacheinfo", f"100644,{bid},{path}")
    git("checkout", "--", path)


def build_of(data):
    import re
    m = re.search(rb"const BUILD='([^']*)'", data)
    return m.group(1).decode() if m else "?"


def main():
    # 0. 前置檢查
    top = git("rev-parse", "--show-toplevel", check=False)
    if top.returncode != 0:
        raise SystemExit("❌ 這裡不是 git repo。請先 cd 到原始 repo（有 index.html 和 AGENTS.md 的那個資料夾）。")
    os.chdir(top.stdout.decode().strip())
    if not (os.path.exists("index.html") and os.path.exists("AGENTS.md")):
        raise SystemExit("❌ 這個資料夾看起來不是 GOO BLASTER（找不到 index.html 或 AGENTS.md）。")
    dirty = out("status", "--porcelain", "--untracked-files=no")
    if dirty:
        raise SystemExit("❌ 有尚未提交的變更，為了安全先停下來（不會幫你 stash 或 reset）：\n"
                         + dirty + "\n請先 commit 這些變更，再重跑一次。")
    orig_branch = out("rev-parse", "--abbrev-ref", "HEAD")
    head = out("rev-parse", "HEAD")

    # 1. 取得雲端分支
    print(f"→ 下載雲端分支 {CLOUD_BRANCH} …")
    f = git("fetch", CLOUD_URL, f"{CLOUD_BRANCH}:{CLOUD_REF}", check=False)
    if f.returncode != 0:
        if git("rev-parse", "--verify", "--quiet", CLOUD_REF, check=False).returncode != 0:
            sys.stderr.write(f.stderr.decode("utf-8", "replace"))
            raise SystemExit("❌ 下載失敗，而且本機也沒有之前下載過的版本。請確認網路與 GitHub 登入。")
        print("  ⚠ 下載失敗，改用本機上次下載的版本。")
    cloud = out("rev-parse", CLOUD_REF)
    if git("cat-file", "-e", BASE + "^{commit}", check=False).returncode != 0:
        raise SystemExit(f"❌ 找不到基準 commit {BASE}（v0.9.83 產物）。雲端分支可能被重寫過，請停下來回報。")

    local_ix, base_ix, cloud_ix = (norm(content(blob(r, "index.html"))) for r in ("HEAD", BASE, cloud))
    print(f"  原始 repo 目前：{build_of(local_ix)}（分支 {orig_branch}，{head[:7]}）")
    print(f"  合併基準：      {build_of(base_ix)}（{BASE}，對應原始 repo 的 {BASE_SOURCE}）")
    print(f"  雲端分支：      {build_of(cloud_ix)}（{cloud[:7]}）")
    if local_ix == cloud_ix:
        print("\n✅ 原始 repo 的 index.html 已經跟雲端分支一樣——看起來已經併過了，什麼都不用做。")
        return
    if local_ix != base_ix:
        print("  ⚠ 原始 repo 的 index.html 在 v0.9.83 之後有自己的改動，會做三方合併，可能出現衝突。")

    # 2. 開新分支（原本的分支完全不動）
    name = "cloud-merge-" + build_of(cloud_ix).replace(".", "")
    n = 1
    while git("rev-parse", "--verify", "--quiet", "refs/heads/" + name, check=False).returncode == 0:
        n += 1; name = f"cloud-merge-{build_of(cloud_ix).replace('.', '')}-{n}"
    git("switch", "-c", name)
    print(f"\n→ 在新分支 {name} 上合併（{orig_branch} 不會被動到）\n")

    changed = [l.split("\t") for l in out("diff", "--name-status", "--no-renames", BASE, cloud).splitlines() if l]
    took, merged, same, conflicts, notes = [], [], [], [], []
    for st, path in changed:
        b, c, l = blob(BASE, path), blob(cloud, path), blob("HEAD", path)
        nb, nc, nl = (norm(content(x)) if x else None for x in (b, c, l))
        if nl == nc:
            same.append(path); continue
        if path in APPEND_DOCS and nl != nb:
            bd, cd, ld = nb, nc, norm(content(l))
            if not cd.startswith(bd):
                conflicts.append(path); notes.append(f"{path}：雲端版不是單純在檔尾追加，沒有自動處理"); continue
            extra = cd[len(bd):]
            if extra.strip() and extra.strip() in ld:
                same.append(path); continue
            sep = b"" if ld.endswith(b"\n") else b"\n"
            stage(path, like(ld + sep + extra, content(l))); merged.append(path + "（雲端新增的章節接在檔尾）"); continue
        if path in STATUS_DOCS and nl != nb:
            with open(path.replace(".md", ".cloud.md"), "wb") as fh:
                fh.write(content(c))
            notes.append(f"{path}：原始 repo 也改過，雲端版另存為 {path.replace('.md', '.cloud.md')}（未提交），請人工合併後刪掉它")
            continue
        if nl == nb:   # 只有雲端改過 → 直接採用雲端版（換行跟原始 repo 那份一致）
            if c is None:
                git("rm", "-q", "--", path)
            else:
                stage(path, like(content(c), content(l)) if l else content(c))
            took.append(path); continue
        # 兩邊都改過 → 三方合併
        if c is None or l is None:
            conflicts.append(path); notes.append(f"{path}：一邊刪除、一邊修改，沒有自動處理"); continue
        with tempfile.TemporaryDirectory() as td:
            ps = []
            for tag, data in (("local", nl), ("base", nb or b""), ("cloud", nc)):
                p = os.path.join(td, tag); open(p, "wb").write(data); ps.append(p)
            r = subprocess.run(["git", "merge-file", "-p", "-L", "原始repo", "-L", "v0.9.83", "-L", "雲端分支", *ps],
                               capture_output=True)
        if r.returncode == 0:
            stage(path, like(r.stdout, content(l))); merged.append(path)
        elif r.returncode > 0:
            with open(path, "wb") as fh:
                fh.write(like(r.stdout, content(l)))
            conflicts.append(path)
        else:
            conflicts.append(path); notes.append(f"{path}：無法合併（可能是二進位檔），維持原始 repo 版本")

    print(f"  直接採用雲端版：{len(took)} 個檔案")
    for p in took: print("    + " + p)
    print(f"  兩邊都改過、自動合併成功：{len(merged)} 個")
    for p in merged: print("    ⇄ " + p)
    if same: print(f"  兩邊已經一樣（略過）：{len(same)} 個")
    for s in notes: print("  ⚠ " + s)

    if conflicts:
        print(f"\n❌ 有 {len(conflicts)} 個檔案合不起來（已寫入衝突標記 <<<<<<< ======= >>>>>>>，尚未提交）：")
        for p in conflicts: print("    ✗ " + p)
        print(f"\n其他檔案已經暫存在分支 {name} 上、但**還沒 commit**。原本的分支 {orig_branch} 完全沒被動到。")
        print("下一步：把衝突檔案修好 → git add 它們 → git commit。或交給本機的 Claude 處理。")
        sys.exit(2)

    msg = (f"merge: bring cloud branch {build_of(cloud_ix)} back into the source repo\n\n"
           f"Cloud: {cloud}\nBase: {BASE} (GitHub build of v0.9.83, source {BASE_SOURCE})\n"
           f"Per-file three-way merge by tools/merge_cloud_branch.py")
    if out("diff", "--cached", "--name-only"):
        git("commit", "-q", "-m", msg)
    print(f"\n✅ 已在新分支 {name} 上 commit：{out('rev-parse', '--short', 'HEAD')}")
    print("下一步：")
    print("  1. 跑整套測試：python run_tests.py   （全綠才繼續）")
    print(f"  2. 確認沒問題後併進原本的分支：git switch {orig_branch}  然後  git merge --ff-only {name}")
    print("  3. 回報給 Claude：把這個視窗的輸出貼回去。（這支腳本不會 push）")


if __name__ == "__main__":
    main()
