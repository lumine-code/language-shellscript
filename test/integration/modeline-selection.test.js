const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

describe("Shell Script modeline selection", () => {
  let grammar;

  beforeEach(async () => {
    const pkg = await lumine.packages.activatePackage("language-shellscript");
    assert.equal(fs.realpathSync(pkg.path), path.resolve(__dirname, "../.."));
    grammar = lumine.grammars.grammarForScopeName("source.shell");
  });

  it("selects extensionless files from Vim filetype, ft, and syntax modelines", () => {
    for (const key of ["filetype", "ft", "syntax"]) {
      const text = "// vim: set tabstop=4 set " + key + "=bash:";
      assert.equal(lumine.grammars.selectGrammar("modeline", text).scopeName, "source.shell");
    }
  });

  it("preserves token order and modelines on a later supplied prefix line", () => {
    assert.equal(grammar.firstLineRegex.test("vim: ft=bash"), false);
    assert.equal(grammar.firstLineRegex.test("ft=bash // vim: set tabstop=4"), false);
    assert.equal(grammar.firstLineRegex.test("preceding line\n// vim: set ft=bash:"), true);
  });

  it("accepts a complete alias followed by a line ending without a colon", () => {
    for (const ending of ["\n", "\r\n"])
      for (const key of ["filetype", "ft", "syntax"])
        for (const shell of ["sh", "bash", "ksh", "zsh"]) {
          const prefix = "# vim: set " + key + "=";
          const text = prefix + shell + ending + ending + 'echo "hi"';
          assert.equal(
            lumine.grammars.selectGrammar("modeline", text).scopeName,
            "source.shell",
            text,
          );
          assert.notEqual(
            lumine.grammars.selectGrammar("modeline", prefix + shell + "-extra" + ending).scopeName,
            "source.shell",
          );
        }
  });

  it("keeps failed modelines from revisiting Vim and set tokens", () => {
    assert.ok(grammar.firstLineRegex.source.includes("(?:(?!vim\\b).)*vim\\b"));
    assert.ok(grammar.firstLineRegex.source.includes("(?:(?!\\bset\\b).)*\\bset\\b"));
    for (const text of ["vim " + " set ".repeat(16000) + "x", "vim ".repeat(16000) + "x"]) {
      assert.equal(grammar.firstLineRegex.test(text), false);
      assert.notEqual(lumine.grammars.selectGrammar("modeline", text).scopeName, "source.shell");
    }
  });
});
