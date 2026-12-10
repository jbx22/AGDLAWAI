import assert from "node:assert/strict";
import test from "node:test";
import { readChatCompletionEvents } from "../src/lib/llm/completionStream.ts";

function stream(text) {
    const bytes = new TextEncoder().encode(text);
    return new ReadableStream({
        start(controller) {
            for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
            controller.close();
        },
    });
}

test("reads fragmented Arabic text and CRLF frames until the completion marker", async () => {
    const frames = ': heartbeat\r\n\r\ndata: {"text":"عقد"}\r\n\r\ndata: [DONE]\r\n\r\n';
    const received = [];
    for await (const event of readChatCompletionEvents(stream(frames))) received.push(event);
    assert.deepEqual(received, [{text:"عقد"}]);
});

test("delivers completed frames before reporting a premature end of stream", async () => {
    const received = [];
    await assert.rejects(async () => {
        for await (const event of readChatCompletionEvents(stream('data: {"text":"partial"}\n\ndata: {"text":'))) {
            received.push(event);
        }
    }, /ended before completion/);
    assert.deepEqual(received, [{text:"partial"}]);
});
