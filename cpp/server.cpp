// Simple TCP echo server: localhost port 5050.
// Linux/macOS: g++ server.cpp -o tcp-server && ./tcp-server
// Windows: build with MSVC/MinGW; Winsock headers and ws2_32 linking are required.
#include <iostream>
#include <string>
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#pragma comment(lib, "Ws2_32.lib")
#else
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#endif
int main() {
#ifdef _WIN32
    WSADATA wsa; if (WSAStartup(MAKEWORD(2,2), &wsa)!=0) { std::cerr<<"WSA init failed\n"; return 1; }
    SOCKET server=socket(AF_INET,SOCK_STREAM,0); if(server==INVALID_SOCKET){std::cerr<<"socket failed\n";return 1;}
#else
    int server=socket(AF_INET,SOCK_STREAM,0); if(server<0){perror("socket");return 1;}
#endif
    sockaddr_in addr{}; addr.sin_family=AF_INET; addr.sin_addr.s_addr=htonl(INADDR_LOOPBACK); addr.sin_port=htons(5050);
    int opt=1;
#ifdef _WIN32
    setsockopt(server,SOL_SOCKET,SO_REUSEADDR,(const char*)&opt,sizeof(opt));
    if(bind(server,(sockaddr*)&addr,sizeof(addr))==SOCKET_ERROR||listen(server,5)==SOCKET_ERROR){std::cerr<<"bind/listen failed\n";return 1;}
#else
    setsockopt(server,SOL_SOCKET,SO_REUSEADDR,&opt,sizeof(opt));
    if(bind(server,(sockaddr*)&addr,sizeof(addr))<0||listen(server,5)<0){perror("bind/listen");return 1;}
#endif
    std::cout<<"TCP demo server listening on 127.0.0.1:5050\n";
    while(true){
#ifdef _WIN32
        SOCKET client=accept(server,nullptr,nullptr); if(client==INVALID_SOCKET)continue;
#else
        int client=accept(server,nullptr,nullptr); if(client<0)continue;
#endif
        char buffer[1024]={0};
#ifdef _WIN32
        int n=recv(client,buffer,sizeof(buffer)-1,0);
#else
        ssize_t n=recv(client,buffer,sizeof(buffer)-1,0);
#endif
        if(n>0){std::string msg(buffer,n);std::cout<<"Received: "<<msg<<"\n";std::string response="ACK from TCP server: "+msg;send(client,response.c_str(),(int)response.size(),0);}
#ifdef _WIN32
        closesocket(client);
#else
        close(client);
#endif
    }
#ifdef _WIN32
    closesocket(server);WSACleanup();
#else
    close(server);
#endif
    return 0;
}
