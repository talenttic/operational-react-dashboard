import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decodeBase64Value,
  extractUnsignedSamlIdentity,
  getSamlAttributeValue,
  getSamlProfileValues,
  getXmlTagValue,
  parseIdTokenPayload,
  toStringList,
} from "./ssoParsing";

test("parseIdTokenPayload parses base64url token payload", () => {
  const payload = Buffer.from(JSON.stringify({ sub: "user_1", nonce: "nonce_1" }), "utf8").toString("base64url");
  const token = `header.${payload}.signature`;

  const parsed = parseIdTokenPayload(token);
  assert.equal(parsed?.sub, "user_1");
  assert.equal(parsed?.nonce, "nonce_1");
  assert.equal(parseIdTokenPayload("invalid"), null);
});

test("xml helpers extract tag and attribute values", () => {
  const xml = `
    <Assertion>
      <NameID>user@example.com</NameID>
      <Attribute Name="roles">
        <AttributeValue>admin ops</AttributeValue>
      </Attribute>
    </Assertion>
  `;

  assert.equal(getXmlTagValue(xml, "NameID"), "user@example.com");
  assert.equal(getSamlAttributeValue(xml, ["roles"]), "admin ops");
  assert.equal(getSamlAttributeValue(xml, ["missing"]), null);
});

test("toStringList and getSamlProfileValues normalize mixed claim shapes", () => {
  assert.deepEqual(toStringList("admin, ops user"), ["admin", "ops", "user"]);
  assert.deepEqual(toStringList(["admin", { value: "ops" }, ["user,viewer"]]), ["admin", "ops", "user", "viewer"]);

  const profile: Record<string, unknown> = {
    roles: ["admin", { value: "ops" }],
  };
  assert.deepEqual(getSamlProfileValues(profile, "roles"), ["admin", "ops"]);
});

test("extractUnsignedSamlIdentity maps email/name/role hints", () => {
  const xml = `
    <Assertion>
      <NameID>fallback@example.com</NameID>
      <Attribute Name="email"><AttributeValue>user@example.com</AttributeValue></Attribute>
      <Attribute Name="displayName"><AttributeValue>Jane Doe</AttributeValue></Attribute>
      <Attribute Name="roles"><AttributeValue>admin, editor</AttributeValue></Attribute>
    </Assertion>
  `;
  const encoded = Buffer.from(xml, "utf8").toString("base64");

  const result = extractUnsignedSamlIdentity({
    encodedAssertion: encoded,
    roleAttributeNames: ["roles"],
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.email, "user@example.com");
    assert.equal(result.name, "Jane Doe");
    assert.deepEqual(result.roleHints, ["admin", "editor"]);
  }

  const invalid = extractUnsignedSamlIdentity({
    encodedAssertion: "%%%",
    roleAttributeNames: ["roles"],
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "unable_to_decode_assertion");

  assert.equal(decodeBase64Value(encoded)?.includes("Assertion"), true);
});
