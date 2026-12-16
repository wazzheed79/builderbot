import test from "node:test";
import assert from "node:assert/strict";
import { suggestEmailFix } from "../lib/email-typo.mjs";

test("common slips get the address that was meant", () => {
  const cases = {
    "wazzheed@gamil.com": "wazzheed@gmail.com",
    "jane@gmial.com": "jane@gmail.com",
    "jane@gmail.con": "jane@gmail.com",
    "jane@gmail.co": "jane@gmail.com",
    "jane@gmailcom": "jane@gmail.com",
    "jane@gnail.com": "jane@gmail.com",
    "Jane.Smith@Hotmial.co.uk": "Jane.Smith@hotmail.co.uk",
    "jane@hotmail.co.ukk": "jane@hotmail.co.uk",
    "jane@hotmal.com": "jane@hotmail.com",
    "jane@outlok.com": "jane@outlook.com",
    "jane@yahooo.co.uk": "jane@yahoo.co.uk",
    "jane@icloud.co": "jane@icloud.com",
    "jane@btinternt.com": "jane@btinternet.com",
    "  jane@gamil.com  ": "jane@gmail.com",
  };
  for (const [typed, meant] of Object.entries(cases)) {
    assert.equal(suggestEmailFix(typed), meant, typed);
  }
});

test("correct and business addresses are left alone", () => {
  for (const ok of [
    "wazzheed@gmail.com",
    "jane@hotmail.co.uk",
    "jane@outlook.com",
    "jane@mail.com",
    "jane@me.com",
    "hello@chuffedquotes.co.uk",
    "john@smithbuilding.co.uk",
    "office@premierplumbing.com",
    "jan@heegstra.io",
    "sam@gmailbusiness.co.uk",
  ]) {
    assert.equal(suggestEmailFix(ok), null, ok);
  }
});

test("unfinished or odd input gives no suggestion", () => {
  for (const partial of ["", null, undefined, "jane", "jane@", "jane@g", "jane@gm", "@gmail.com", "a@b@gamil.com"]) {
    assert.equal(suggestEmailFix(partial), null, String(partial));
  }
});
