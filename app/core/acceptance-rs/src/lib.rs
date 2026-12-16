//! Native Rust executor of the PT-BR acceptance features. It drives the built CLI as a child
//! process and shares no step code with the Cucumber executor.

pub mod discovery;
pub mod engine;
pub mod harness;
pub mod processes;
pub mod report;
pub mod steps;
pub mod world;
