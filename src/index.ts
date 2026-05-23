import express, { Request } from "express";
const app = express();
import http from "http";
import { WebSocketServer } from "ws";
import axios from "axios";
import { MessageDTO } from "./types";

const server = http.createServer(app);

const wss = new WebSocketServer({ server });

const conversations: Record<string, Set<any>> = {};

wss.on("connection", async (ws: any, req: Request) => {
  const url = new URL(req.url!, `http://${req.headers.host}`);
  const token = url.searchParams.get("token");
  try {
    const { data } = await axios.get(
      `http://localhost:3000/api/user/getUserConversations`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );
    // console.log(data);
    if (!data) return console.log(`Error on joining room ${data}`);
    ws.username = data.user.username;
    ws.token = token;
    ws.conversations = data.conversationIds;
    // console.log("user Logined", data.user.username, ws.conversations);
  } catch (error) {
    return console.log(`Error on joining room ${error}`);
  }

  ws.on("message", async (message: any) => {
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
      // console.log("join for conversations Id", conversationId);
      const isUserAccess = ws.conversations.some(
        (id: string) => id === conversationId,
      );
      if (!isUserAccess) return console.log("Access Denied");
      if (!conversations[conversationId])
        conversations[conversationId] = new Set();

      conversations[conversationId].add(ws);

      // conversations[conversationId].forEach((elem) => {
      //   console.log(elem.username);
      // });
    }

    if (data.type === "message") {
      //   console.log("its message", ws.conversationId, ws.username);
      const { tempMessageId, content, conversationId } = data.payload;
      let message: MessageDTO;
      try {
        const res = await axios.post(
          `http://localhost:3000/api/chat/conversations/${conversationId}/messages`,
          {
            content,
          },
          {
            headers: {
              Authorization: `Bearer ${ws.token}`,
            },
          },
        );
        console.log("new Created Message response", res.data);
        message = res.data.newMessage;
        // if (!res) return console.log();
      } catch (error) {
        return console.log(`Error on saving Mssg ${error}`);
      }
      const room = conversations[conversationId];
      if (!room) return;
      //   console.log(conversation);
      room.forEach((client: any) => {
        console.log(client.username);
        if (
          client.readyState === 1
          //   client.conversationId === ws.conversationId
        ) {
          console.log("after filter", client.username);
          client.send(
            JSON.stringify({
              type: "message",
              payload: {
                tempMessageId,
                conversationId,
                ...message,
              },
            }),
          );
        }
      });
    }

    if (data.type === "delivered") {
      const { messageId, username, conversationId } = data.payload;
      let updatedMessage: MessageDTO;
      try {
        const resData = await axios.post(
          "http://localhost:3000/api/chat/messages/updateStatus",
          {
            messageId,
          },
          {
            headers: {
              Authorization: `Bearer ${ws.token}`,
            },
          },
        );
        updatedMessage = resData.data.updatedMessage;
        // console.log(updatedMessage);
      } catch (error) {
        console.log(`Error in updating status ${error}`);
      }

      conversations[conversationId].forEach((client) => {
        if (client.username === username) {
          client.send(
            JSON.stringify({
              type: "delivered",
              payload: {
                messageId,
                status: updatedMessage.status,
              },
            }),
          );
        }
      });
    }

    if (data.type === "typing") {
      const { conversationId, username, indicatorFlag } = data.payload;
      conversations[conversationId].forEach((client) => {
        if (client.username !== ws.username) {
          client.send(
            JSON.stringify({
              type: "typing",
              payload: {
                conversationId,
                username,
                indicatorFlag,
              },
            }),
          );
        }
      });
    }

    if (data.type === "seen") {
      const { conversationId, username, messageId } = data.payload;
      try {
        const { data } = await axios.put(
          `http://localhost:3000/api/chat/conversation/updateMessageSeen`,
          {
            conversationId,
            username,
            messageId,
          },
          {
            headers: {
              Authorization: `Bearer ${ws.token}`,
            },
          },
        );

        console.log(data);
        conversations[conversationId].forEach((client) => {
          client.send(
            JSON.stringify({
              type: "seen",
              payload: {
                seen: true,
                username,
                conversationId,
                messageId,
              },
            }),
          );
        });
      } catch (error) {
        console.log(`Error On updating message seen ${error}`);
      }
    }

    if (data.type === "offer") {
      const { conversationId, offer, username } = data.payload;
      conversations[conversationId].forEach((client) => {
        if (username !== client.username)
          client.send(
            JSON.stringify({
              type: "offer",
              payload: {
                offer,
                conversationId,
                username,
              },
            }),
          );
      });
    }

    if (data.type === "answer") {
      const { conversationId, answer, username } = data.payload;
      conversations[conversationId].forEach((client) => {
        if (client.username !== username)
          client.send(
            JSON.stringify({
              type: "answer",
              payload: {
                answer,
                conversationId,
                username,
              },
            }),
          );
      });
    }

    if (data.type === "iceCandidate") {
      const { conversationId, candidate, username } = data.payload;
      conversations[conversationId].forEach((client) => {
        if (client.username !== username)
          client.send(
            JSON.stringify({
              type: "iceCandidate",
              payload: {
                conversationId,
                candidate,
              },
            }),
          );
      });
    }

    if (data.type === "callDisconnect") {
      const { conversationId, username } = data.payload;
      conversations[conversationId].forEach((client) => {
        if (username !== client.username) {
          client.send(
            JSON.stringify({
              type: "callDisconnect",
              payload: {
                username,
                conversationId,
              },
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
