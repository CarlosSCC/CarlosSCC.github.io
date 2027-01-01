---
title: "Designing ContextStudio: A Self-Hosted RAG Vault & Scoped Read-Only MCP Server"
description: "How a single-node RAG system keeps source documents downloadable, storage decisions explicit, and agent access read-only — and where its current guarantees stop."
pubDate: 2027-01-01
---

Most retrieval-augmented generation demos stop at a useful answer. The harder questions start immediately afterward: Where is the original file? Which tenant does this chunk belong to? What happens when embedding fails halfway through an upload? Can an agent delete the evidence it was asked to summarize?

[ContextStudio](https://github.com/CarlosSCC/ContextStudio) is my attempt to answer those questions in a self-hosted system. It combines an ingestion gateway, an S3-compatible document vault, a vector index, and a read-only Model Context Protocol (MCP) server. This is an as-built account rather than a design pitch. It describes the implementation at commit [`3ca2dcb`](https://github.com/CarlosSCC/ContextStudio/tree/3ca2dcb) and separates shipped behavior from the places where the architecture is only a seam for future work.

> **Scope.** ContextStudio is a single-node system. It has no benchmark results, no multi-node deployment, and no OCR pipeline. Any capacity figures below are documented design targets, not measurements.

## A retrieval system should remember its sources

A vector index is a derived artifact. It holds chunks and coordinates, not the document a user uploaded. If that is the only thing a RAG service keeps, citations become labels rather than links to evidence, and re-indexing becomes an exercise in hoping the original still exists somewhere.

ContextStudio keeps three kinds of state: original files in object storage, lifecycle and identity records in SQLite, and chunk embeddings in ChromaDB. The web interface and MCP server sit on top of the same retrieval core. A browser can upload and search documents through server-rendered pages. An MCP client can list collections, search a tenant's knowledge base, and query a `chat_memory` collection, but it has no tool for uploading, changing, or deleting anything.

That split is the central design decision. A useful retrieval service has to preserve provenance, keep tenant scope unambiguous, and give automated clients less authority than human operators. The rest of the architecture follows from those constraints.

## One process, three stores, explicit seams

The current deployment is a FastAPI process connected to MinIO, SQLite, ChromaDB, and, optionally, an OpenAI-compatible embedding endpoint. The diagram shows those runtime paths and the layer that owns each dependency.

```mermaid title="Figure 1. ContextStudio's request paths and the adapters shipped in the current repository."
flowchart TB
  subgraph clients["Clients"]
    direction LR
    browser["Browser<br/>Jinja2 + HTMX"]
    agent["MCP client<br/>Bearer API key"]
  end

  subgraph process["FastAPI process · single node"]
    direction TB
    entry["web/ · api/ · /mcp"]
    core["core/<br/>ingestion and retrieval"]
    ports["ports/<br/>six Protocol interfaces"]
    adapters["adapters/<br/>MinIO · SQLite · Chroma<br/>embedders · local auth · extractors"]
    entry --> core
    core --> ports
    adapters -. "implement" .-> ports
  end

  browser --> entry
  agent --> entry

  minio[("MinIO<br/>source documents")]
  sqlite[("SQLite<br/>metadata and state")]
  chroma[("ChromaDB<br/>tenant vectors")]
  embedding["OpenAI-compatible<br/>embedding API"]

  adapters --> minio
  adapters --> sqlite
  adapters --> chroma
  adapters -. "optional outbound HTTP" .-> embedding
```

Read from top to bottom: both clients enter through FastAPI. The web and API routes and the `/mcp` server call the ingestion or retrieval core. Core code depends on Protocol interfaces, and concrete adapters implement those interfaces and talk to external systems. `main.py` selects the adapters at startup and injects them; the domain code never constructs a MinIO client or opens a Chroma connection.

The local embedding path stays inside the process. The HTTP embedding path leaves it, which is why that edge is dotted and labelled optional. No diagram box represents Qdrant, PostgreSQL, RustFS, or OIDC because none of those adapters exists in this version.

## Ports are only useful if something enforces them

The repository defines six ports: `BlobStoragePort`, `MetadataRepositoryPort`, `VectorStorePort`, `EmbedderPort`, `AuthPort`, and `TextExtractorPort`. They are Python `Protocol` classes, so the core can depend on behavior without importing a vendor package. The ingestion service accepts those protocols in its constructor and has no reference to boto3, ChromaDB, or SQLite.

That property does not maintain itself. Import-linter turns the intended dependency direction into a build check. One contract fixes the layer order from entry points through core and ports down to domain. Another forbids the core, ports, and domain from importing adapters or vendor libraries at all. A trimmed version of the rule looks like this:

```toml
[[tool.importlinter.contracts]]
name = "Core Must Never Import Adapters or Vendor SDKs"
type = "forbidden"
source_modules = [
    "contextstudio.core",
    "contextstudio.ports",
    "contextstudio.domain",
]
forbidden_modules = [
    "contextstudio.adapters",
    "boto3",
    "chromadb",
    "aiosqlite",
    "fastapi",
    "pypdf",
]
```

CI also runs Ruff and MyPy in strict mode. The boundary therefore has a mechanical definition: if an ingestion change reaches directly for boto3, the dependency check fails before review. This avoids relying on reviewers to notice that one convenient import crossed a layer.

What exists today is narrower than the architecture permits. The shipped adapters cover MinIO through boto3, SQLite through `aiosqlite`, ChromaDB over HTTP, a deterministic local feature-hashing embedder, an OpenAI-compatible HTTP embedder, local or disabled authentication, and PDF/Markdown extraction. Moving to Qdrant, PostgreSQL, another S3 implementation, or OIDC means writing and testing a new adapter. The ports make that work contained; they do not make it finished.

## The three-store contract

Each store has a different job and a different naming rule. Those rules are where tenant isolation and provenance become concrete.

| Store | Responsibility | Layout in the current adapter |
| --- | --- | --- |
| MinIO | Original binary documents for download and citation | `{tenant_id}/{file_id}/{sanitized_filename}` |
| SQLite | File state, chunk counts, users, and API keys | Files are unique by `(tenant_id, collection_name, sha256_hash)` |
| ChromaDB | Chunk text, metadata, and vectors | Physical collection `{tenant_id}__{collection_name}` |

The object key keeps the upload separate from the filename, so two files with the same name do not overwrite each other. The SQLite uniqueness rule makes deduplication a property of a tenant's collection, not of the whole database. ChromaDB gets both a physical collection name scoped to the tenant and a `tenant_id` metadata field. Queries include a tenant filter even though the collection name is already isolated.

Text submitted for ingestion is the exception to the object-vault pattern. It is stored with `minio_key` set to `inline://{file_id}` and never written to MinIO. That avoids manufacturing an object for a chat summary, but it means `minio_key` is a locator with two possible schemes, not a guarantee that every row has a downloadable blob.

There is no distributed transaction across these stores. Ingestion writes them in sequence, so a process failure can leave an object without a metadata row, vectors without an `indexed` status, or both. Retrying a failed upload after the original failure can make this more visible: the code allocates a new `file_id`, while vectors from the earlier attempt remain keyed to the old one. Startup recovery changes interrupted metadata rows to `failed`; it does not reconcile or delete data in the other stores. The current system has failure states, but no cross-store garbage collector.

## Upload is a state machine with a sharp edge

The HTTP layer reads the entire upload before calling the ingestion service. The service enforces a 50 MB limit, restricts extensions to `.pdf`, `.txt`, and `.md`, and computes SHA-256 over the complete byte string. "Streaming upload" would be a misleading description: the hash is content-addressed deduplication, not an incremental digest over a stream.

The deduplication lookup uses tenant, collection name, and hash. If a matching record is already `indexed` or `processing`, the request returns that record instead of creating new work. A `failed` record is deliberately not treated as a duplicate. The upload proceeds with a new file ID and overwrites the logical row through the unique hash constraint, which is what makes a failed job retryable by uploading the same content again.

For a new or retried upload, the sequence is:

1. Upload the original bytes to the object vault.
2. Upsert a SQLite record in `processing`.
3. Schedule extraction, chunking, embedding, and vector upsert as an in-process FastAPI background task.
4. Mark the record `indexed` with its chunk count, or `failed` with the error message.

The ordering explains several visible behaviors. The object exists before the metadata row, so a SQLite failure can leave an orphaned object. The vector upsert happens before the final status update, so a failure there can leave searchable vectors attached to a record that is not indexed. A retry replaces the row's file ID, and the old object and old chunk IDs are not cleaned up. These are not hypothetical edge cases invented for a diagram; they follow directly from the order of writes and the absence of a reconciler.

The background execution model has a similar boundary. FastAPI background tasks live in the API process, which is adequate for a single-node deployment and inadequate as a durable queue. If the process stops mid-ingestion, the task disappears. On startup, ContextStudio calls `recover_stuck_jobs`, which marks every lingering `processing` row as failed with "Interrupted by server restart". That prevents records from remaining permanently in flight. It does not resume extraction, reuse completed embeddings, or clean up partial vectors. Recovery here means making the state honest, not finishing the work.

The choice also affects memory. Reading a 50 MB upload into memory is acceptable for a small self-hosted deployment, but it is not a streaming pipeline. Concurrent large uploads multiply that footprint, and the limit should be treated as an operational constraint rather than a performance feature.

## What dimension validation actually guarantees

Changing embedding models is one of the easiest ways to corrupt a vector collection. Vectors from different models generally do not share a useful coordinate system, even when their lengths match. ContextStudio stores `embedding_model` and `embedding_dimensions` in ChromaDB collection metadata and checks the stored dimensions against the active embedder before an upsert or query. A mismatch raises an error that the API maps to HTTP 422.

The check is intentionally narrow. If collection metadata is absent, validation returns without complaint. The comparison covers dimensions, not the stored model name, and it does not inspect every vector's length or verify which model produced it. An embedder that changes model while keeping the same dimension would pass. The check catches a common deployment mistake; it is not a complete compatibility contract or a migration mechanism. Swapping models requires a new collection and a re-indexing plan, not just a configuration edit.

## Read-only is a capability decision

ContextStudio exposes a Streamable HTTP MCP endpoint at `/mcp`. It registers exactly three tools:

- `list_knowledge_collections` returns the authenticated tenant's collections and chunk counts.
- `search_knowledge_base` performs semantic search with a `top_k` between 1 and 25.
- `recall_chat_memory` searches the tenant's `chat_memory` collection, defaulting to three results.

There are no upload, update, or delete handlers to disable at runtime. The read-only property comes from the surface that does not exist. MCP tool annotations mark these handlers as read-only, but annotations are hints to clients, not an authorization boundary. The boundary is the handler list, backed by the retrieval service.

Tenant identity comes from the authenticated actor. With auth enabled, the MCP token verifier resolves the bearer credential through `AuthPort` and puts the user's tenant in the token claims. The tool functions accept a `tenant_id` parameter for compatibility, then discard it. A caller cannot widen scope by changing an argument; the scope comes from the credential or, when authentication is disabled, from the configured default tenant in an admin context.

Search results carry the chunk text and score along with `source_filename`, `file_id`, and `minio_key`. That gives an agent a pointer back to the source rather than an anonymous paragraph. It does not give the agent a download tool, and the read-only MCP surface has no way to retrieve the object bytes itself.

`recall_chat_memory` is the most easily oversold part of this design. It retrieves summaries that have already been ingested as text into the `chat_memory` collection. ContextStudio contains no conversation summarizer and no compression step. A client that wants compact long-term memory must produce summaries and submit them through the text ingestion path. The saving comes from choosing what to ingest, not from a hidden token compressor inside the server.

## Authentication controls and the gaps

Local authentication uses Argon2 password hashing through `pwdlib`. After login, the browser receives a signed `cs_session` cookie with `HttpOnly` and `SameSite=Lax` attributes and a finite lifetime. Personal API keys use the `cs_live_` prefix. The server stores a SHA-256 hash of the key, not the key itself, and resolves a bearer credential to its owning user so the tenant and role follow the key.

The weak point is cross-site request forgery enforcement. For cookie-authenticated state-changing API requests, the check requires either `HX-Request: true` or a non-empty `X-CSRF-Token` header. Web routes check only `HX-Request`. That establishes the presence of a custom header, which stops a simple cross-origin HTML form, but it does not validate a token tied to the session. It is a useful hurdle, not a complete CSRF defense.

Two deployment decisions matter just as much. Authentication is configurable as `disabled`, `local`, or `oidc`, but only local and disabled implementations ship. The OIDC settings are configuration fields, not an OIDC client; selecting that provider does not provide an SSO implementation. Disabled auth deliberately creates a default admin identity, which is appropriate for a local trial and unsafe on an exposed network. None of this warrants the label "production hardened". The concrete controls are real, and so are the gaps.

## The scaling envelope

The repository documents a target of roughly 10–250 users, about 100 GB of stored documents, and around 2 million vector chunks on a single host. Those are design targets with no accompanying benchmark. They are useful because they identify which constraints are expected to fail first.

| Pressure | Why it appears | Response when it appears |
| --- | --- | --- |
| Vector memory | HNSW indexes and query work compete with the process for RAM | Replace the vector adapter with a dedicated service such as Qdrant or pgvector |
| Metadata writes | SQLite has a single-writer model | Move `MetadataRepositoryPort` to PostgreSQL |
| Ingestion duration | Background tasks share the API process and hold uploads in memory | Add a durable queue and worker processes with resumable stages |
| Identity requirements | Local accounts and header-presence CSRF checks do not satisfy enterprise SSO | Implement OIDC and session-bound CSRF tokens |
| Host availability | MinIO, SQLite, ChromaDB, and the API share one failure domain | Replicate state and make the application process stateless |

Every response in that table is a roadmap item, not a shipped capability. Moving a store is also not only an adapter exercise. PostgreSQL changes transaction and locking behavior, an external vector database adds network failure and consistency questions, and a worker queue turns an in-process function call into a durable protocol. A port limits where code changes; it does not erase the operational work of changing a system.

The current system also has no OCR, no multi-node mode, and no automatic retry policy for the HTTP embedding provider. Uploads outside the allowed text and PDF formats fail validation. These limits are compatible with the intended single-node use case, provided the deployment is described that way.

## What I would change next

The architectural boundaries are in place; the next work is about making failure handling match them.

1. **Persist ingestion work.** Record each stage in a durable job table, let workers claim jobs, checkpoint completed stages, and reconcile objects and vectors left by failures. Until then, retries will continue to create new file IDs without removing the old artifacts.
2. **Stream uploads and hashing.** Enforce the size cap while reading, compute SHA-256 incrementally, and stage bytes instead of holding whole files in memory. That makes the limit meaningful under concurrency.
3. **Strengthen request integrity.** Bind CSRF tokens to sessions, set secure cookie defaults for HTTPS deployments, and fail closed when a configured auth provider is unimplemented.
4. **Implement OIDC before claiming SSO.** Then add alternative storage adapters behind integration tests, not just type checks.
5. **Make embedding changes an explicit migration.** Validate model identity as well as dimensions, and give operators a re-index path instead of letting a compatible-looking model silently share a collection.

The broader lesson is that boundaries earn their keep during failure, not during a diagram review. ContextStudio's ports do not make it scale, and import-linter does not make it secure. What they do is make the next decision legible: when SQLite write contention or vector memory becomes the limit, the response is to replace a specific adapter and rerun its contract tests, not to reopen the domain and negotiate with every caller. That is a smaller promise than "vendor agnostic", and a more useful one.
