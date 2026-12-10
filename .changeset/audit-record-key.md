---
"relkit": minor
---

An audit record names the row it is about: the new `key` column holds the row's primary key as JSON, such as `{"id":123}`, with every field of a composite key and an ObjectId as its text on MongoDB. A write addressed by another unique field, such as an email, records the primary key and not that value, and a record holds no other value of the row. The column is nullable: records written by `0.13.1` have no key. Run `relkit db migrate create` after the upgrade to add it.
