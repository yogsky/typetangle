// rdflib.js#451: the interface returned by Namespace() is not the exported NamedNode class
import * as rdf from "rdflib";
export const exfoo: rdf.NamedNode = rdf.Namespace("http://example.com/")("foo");
