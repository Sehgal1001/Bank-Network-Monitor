// TCP client: connects to localhost:5050 and sends a demo message.
// Linux/macOS: g++ client.cpp -o tcp-client && ./tcp-client
// Windows: build with MSVC/MinGW and link ws2_32.
#include <iostream>
#include <string>
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#pragma comment(lib, "Ws2_32.lib")
#else
#include <sys/socket.h>
#include <arpa/inet.h>
#include <unistd.h>
#endif
int main(){
#ifdef _WIN32
    WSADATA wsa;if(WSAStartup(MAKEWORD(2,2),&wsa)!=0){std::cerr<<"WSA init failed\n";return 1;}
    SOCKET s=socket(AF_INET,SOCK_STREAM,0);if(s==INVALID_SOCKET){std::cerr<<"socket failed\n";return 1;}
#else
    int s=socket(AF_INET,SOCK_STREAM,0);if(s<0){perror("socket");return 1;}
#endif
    sockaddr_in server{};server.sin_family=AF_INET;server.sin_port=htons(5050);inet_pton(AF_INET,"127.0.0.1",&server.sin_addr);
#ifdef _WIN32
    if(connect(s,(sockaddr*)&server,sizeof(server))==SOCKET_ERROR){std::cerr<<"Could not connect. Start the server first.\n";closesocket(s);WSACleanup();return 1;}
#else
    if(connect(s,(sockaddr*)&server,sizeof(server))<0){perror("connect");std::cerr<<"Start tcp-server first.\n";close(s);return 1;}
#endif
    std::string message="Hello from C++ TCP client";
    send(s,message.c_str(),(int)message.size(),0);
    char buf[1024]={0};
#ifdef _WIN32
    int n=recv(s,buf,sizeof(buf)-1,0);
#else
    ssize_t n=recv(s,buf,sizeof(buf)-1,0);
#endif
    if(n>0)std::cout<<"Server response: "<<std::string(buf,n)<<"\n";
#ifdef _WIN32
    closesocket(s);WSACleanup();
#else
    close(s);
#endif
    return 0;
}
