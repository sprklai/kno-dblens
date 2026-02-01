//! Application adapters for the skill system.
//!
//! Adapters provide application-specific context and tools to the
//! domain-agnostic skill engine.

mod kno;
mod traits;

pub use kno::KnoAdapter;
pub use traits::{
    AdapterError, ApplicationAdapter, ContextBag, ContextType, ToolCall, ToolDefinition, ToolResult,
};
