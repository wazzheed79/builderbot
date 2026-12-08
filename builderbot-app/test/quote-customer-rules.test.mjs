import test from "node:test";
import assert from "node:assert/strict";
import { customerForQuote } from "../lib/quote-customer-rules.mjs";

const carol = { id: "cust-1", name: "Carol", phone: "07437 327143", email: "", address: "" };

test("A new name with a mobile creates a customer", () => {
  const out = customerForQuote({ customers: [], name: " Dave Smith ", phone: "07700 900123", email: "dave@example.com", address: "Address to be confirmed" });
  assert.equal(out.action, "create");
  assert.deepEqual(out.customer, { name: "Dave Smith", company: undefined, phone: "07700 900123", email: "dave@example.com", address: "" });
});

test("No real name creates nothing", () => {
  assert.equal(customerForQuote({ customers: [], name: "" }).action, "none");
  assert.equal(customerForQuote({ customers: [], name: "Private Client" }).action, "none");
});

test("Same name links to the saved customer, filling blanks only", () => {
  assert.deepEqual(customerForQuote({ customers: [carol], name: "carol", phone: "+44 7437 327143" }), { action: "link", customerId: "cust-1" });
  const out = customerForQuote({ customers: [carol], name: "Carol", email: "carol@example.com" });
  assert.equal(out.action, "update");
  assert.equal(out.customer.email, "carol@example.com");
  assert.equal(out.customer.phone, "07437 327143");
});

test("Same name but a different mobile is a different customer", () => {
  const out = customerForQuote({ customers: [carol], name: "Carol", phone: "07999 111222" });
  assert.equal(out.action, "create");
});

test("A chosen customer gets the mobile or email typed on the quote", () => {
  assert.deepEqual(customerForQuote({ customers: [carol], selectedCustomerId: "cust-1", name: "Carol", phone: "07437327143" }), { action: "link", customerId: "cust-1" });
  const out = customerForQuote({ customers: [carol], selectedCustomerId: "cust-1", name: "Carol", phone: "07999 111222" });
  assert.equal(out.action, "update");
  assert.equal(out.customer.id, "cust-1");
  assert.equal(out.customer.phone, "07999 111222");
});
