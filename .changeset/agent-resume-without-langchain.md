---
"relkit": patch
---

The generated server refuses a continuation of a waiting thread whose agent runs on an adapter other than LangChain without loading `@relkit/langchain`, so such an application needs no LangChain package. Only LangChain agents and graph workflows wait for a reply in protocol version 1; before, LangChain's validator judged the reply of any adapter.
