import express from "express";
const app = express();
import http from "http";
import { WebSocketServer } from "ws";
import axios from "axios";
import { MessageDTO } from "./types";

const server = http.createServer(app);

const wss = new WebSocketServer({ server });

const conversations: Record<string, Set<any>> = {};

wss.on("connection", (ws: any) => {
  ws.on("message", async (message: any) => {
    let data;
    console.log("New Request", ws.username);
    try {
      data = JSON.parse(message.toString()); // it has type  and payload which is userdefined
    } catch (error) {
      return console.log(error);
    }

    if (data.type === "join") {
      const { conversationId, username, token } = data.payload;
      if (!conversationId || !username || !token) return;
      console.log("Join request going for", username, conversationId);
      let resData;
      try {
        const res = await axios.get(
          `http://localhost:3000/api/user/getUser?conversationId=${conversationId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        console.log(res.data);
        if (!res.data) return console.log(`Error on joining room ${res.data}`);
        resData = res.data;
      } catch (error) {
        return console.log(`Error on joining room ${error}`);
      }

      ws.username = resData.user.username;
      ws.token = token;

      if (!conversations[conversationId])
        conversations[conversationId] = new Set();

      conversations[conversationId].add(ws);
      console.log("joined conversation", resData.user.username);

      conversations[conversationId].forEach((elem) => {
        console.log(elem.username);
      });
    }
    // console.log(data, conversations);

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
        console.log(updatedMessage);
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
