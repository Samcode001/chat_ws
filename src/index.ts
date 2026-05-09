import express from "express";
const app = express();
import http from "http";
import { WebSocketServer } from "ws";

const server = http.createServer(app);

const wss = new WebSocketServer({ server });

const conversations: Record<string, Set<any>> = {};

wss.on("connection", (ws: any) => {
  ws.on("message", (message: any) => {
    let data;
    console.log("New Request", ws.username);
    try {
      data = JSON.parse(message.toString()); // it has type  and payload which is userdefined
    } catch (error) {
      return console.log(error);
    }

    if (data.type === "join") {
      const { conversationId, username } = data.payload;
      if (!conversationId || !username) return;
      ws.username = username;

      if (!conversations[conversationId])
        conversations[conversationId] = new Set();

      conversations[conversationId].add(ws);
      console.log("joined conversation", ws.username);

      conversations[conversationId].forEach((elem) => {
        console.log(elem.username);
      });
    }
    // console.log(data, conversations);

    if (data.type === "message") {
      //   console.log("its message", ws.conversationId, ws.username);
      const { content, conversationId } = data.payload;
      const room = conversations[conversationId];
      if (!room) return;
      //   console.log(conversation);
      room.forEach((client: any) => {
        console.log(client.username);
        if (
          client.readyState === 1 &&
          client.username !== ws.username
          //   client.conversationId === ws.conversationId
        ) {
          console.log("after filter", client.username);
          client.send(
            JSON.stringify({
              conversationId,
              content,
              username: ws.username,
            }),
          );
        }
      });
    }
  });

  ws.on("close", () => {
    Object.keys(conversations).map((conversationId) => {
      conversations[conversationId].delete(ws);
      if (conversations[conversationId].size === 0)
        delete conversations[conversationId];
    });

    console.log("socket deleted");
  });
});

app.get("/", (req, res) => {
  res.send(`<h1>Socket healthy</h1>`);
});

server.listen(8080, () => {
  console.log("Listening in 8080");
});
