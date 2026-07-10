# Hướng dẫn Setup VPS Ubuntu deploy react+vite và nodejs

## 1. Đăng nhập VPS với user root

```bash
ssh root@<ip_address>
```

## 2. Tạo user mới

```bash
adduser <username>
```

## 3. Cấp quyền sudo cho user mới

```bash
sudo usermod -aG sudo <username>
```

## 4. Chuyển sang user mới

```bash
su - <username>
```

## 5. Tạo cấu trúc thư mục

```bash
# Tạo thư mục lưu code
mkdir projects

# Tạo thư mục lưu công cụ
mkdir tools
```

## 6. Cài đặt Docker

### 6.1. Tạo thư mục và file cài đặt

```bash
cd tools/
mkdir docker
cd docker
vi install_docker.sh
```

### 6.2. Nội dung file `install_docker.sh`

```bash
#!/bin/bash

# Update package list
sudo apt update

# Install prerequisites
sudo apt install -y apt-transport-https ca-certificates curl software-properties-common

# Add Docker's official GPG key
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

# Add Docker repository
echo "deb [signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Update package list again
sudo apt update

# Install Docker CE
sudo apt install -y docker-ce

# Start and enable Docker service
sudo systemctl start docker
sudo systemctl enable docker

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Verify installation
docker --version
docker-compose --version
```

### 6.3. Cấp quyền thực thi và chạy script

```bash
# Cấp quyền thực thi
chmod +x install_docker.sh

# Chạy script cài đặt
./install_docker.sh
```

### 6.4. Cấp quyền Docker cho user

```bash
sudo usermod -aG docker <username>

# Logout và login lại để áp dụng quyền
exit
su - <username>
```

## 7. Thiết lập SSH Key cho GitHub

### 7.1. Tạo SSH key

```bash
ssh-keygen -t rsa -b 4096 -C "<email>"
```

### 7.2. Lấy nội dung public key

```bash
cat /home/<username>/.ssh/id_rsa.pub
```

### 7.3. Thêm SSH key vào GitHub

1. Copy nội dung từ lệnh trên
2. Vào GitHub → Settings → SSH and GPG keys
3. Click "New SSH key"
4. Paste nội dung và lưu

### 7.4. Test kết nối SSH với GitHub

```bash
ssh -T git@github.com
```

Kết quả mong đợi:

```
Hi <username-github>! You've successfully authenticated, but GitHub does not provide shell access.
```

## 8. Khắc phục lỗi hỏi "yes" nhiều lần

### 8.1. Thêm GitHub vào known_hosts

```bash
ssh-keyscan github.com >> ~/.ssh/known_hosts
chmod 644 ~/.ssh/known_hosts
```

### 8.2. Tạo SSH config

```bash
nano ~/.ssh/config
```

Thêm nội dung:

```
Host github.com
    HostName github.com
    User git
    IdentityFile ~/.ssh/id_rsa
```

### 8.3. Kiểm tra lại kết nối

```bash
ssh -T git@github.com
```

---

## 9. Cấu trúc Dockerfile cho Project

### 9.1. Dockerfile cho Backend (Server)

File `server/Dockerfile`:

```dockerfile
# Production stage
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package.json file
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the rest of the project
COPY . .

# Expose port
EXPOSE 5000

# Start application
CMD ["node", "src/index.js"]
```

### 9.2. Dockerfile cho Frontend (Client)

File `client/Dockerfile` - Multi-stage build với Nginx:

```dockerfile
## Stage 1: Build
FROM node:18-alpine AS build

WORKDIR /app

# Add build-time argument
ARG VITE_BASE_URL

# Add variable env
ENV VITE_BASE_URL=$VITE_BASE_URL

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

# Build the app
RUN npm run build

## Stage 2: Serve with nginx
FROM nginx:alpine

# Copy built app from build stage
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

### 9.3. File nginx.conf cho Client

File `client/nginx.conf`:

```nginx
server {
    listen 80;

    # Đường dẫn này phải khớp với lệnh COPY trong Dockerfile
    root /usr/share/nginx/html;
    index index.html index.htm;

    location / {
        # Dòng mấu chốt để sửa lỗi 404 khi F5
        try_files $uri $uri/ /index.html;
    }
}
```

## 10. Thiết lập GitHub Actions CI/CD với GHCR

Project này sử dụng **GitHub Container Registry (GHCR)** để lưu trữ Docker images. Quy trình deploy:

1. Build và push image lên GHCR trong GitHub Actions
2. Pull image từ GHCR về VPS
3. Chạy container từ image đã pull

### 10.1. Workflow Deploy Backend (admin-page-be)

Tạo file `server/.github/workflows/deploy.yml`:

```yaml
name: Deploy admin-page-be to GHCR

on:
  push:
    branches: [production]

# Định nghĩa biến môi trường
env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }} # Tự động lấy tên repo

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    # Cấp quyền ghi package để đẩy image lên
    permissions:
      contents: read
      packages: write

    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      # 1. Đăng nhập vào GHCR (Dùng token được lưu trong GitHub Actions)
      - name: Log in to the Container registry
        uses: docker/login-action@v2
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      # 2. Build và Push lên GHCR
      - name: Build and push Docker image
        uses: docker/build-push-action@v4
        with:
          context: .
          push: true
          tags: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest

  deploy:
    needs: build-and-push
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to VPS
        uses: appleboy/ssh-action@master
        with:
          host: ${{ secrets.HOST }}
          username: ${{ secrets.USERNAME }}
          password: ${{ secrets.PASSWORD }}
          port: 22
          script: |
            # 1. Đăng nhập vào GHCR trên VPS (Dùng Personal Access Token)
            echo "${{ secrets.VPS_GHCR_PAT }}" | docker login ghcr.io -u ${{ github.actor }} --password-stdin

            # 2. Pull image mới nhất về
            docker pull ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest

            # 3. Stop và xóa container cũ
            docker stop admin-page-be || true
            docker rm admin-page-be || true

            # 4. Chạy container mới
            docker run --name admin-page-be -dp 5000:5000 \
              --env-file /home/marketing/projects/admin-page/envs/be.env \
              ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest

            # 5. Dọn dẹp image cũ (Optional)
            docker image prune -f
```

### 10.2. Workflow Deploy Frontend (admin-page-fe)

Tạo file `client/.github/workflows/deploy.yml`:

```yaml
name: Deploy admin-page-fe to GHCR

on:
  push:
    branches: [production]

# Định nghĩa biến môi trường
env:
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }} # Tự động lấy tên repo

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    # Cấp quyền ghi package để đẩy image lên
    permissions:
      contents: read
      packages: write

    steps:
      - name: Checkout code
        uses: actions/checkout@v3

      # 1. Đăng nhập vào GHCR (Dùng token được lưu trong GitHub Actions)
      - name: Log in to the Container registry
        uses: docker/login-action@v2
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      # 2. Build và Push lên GHCR
      - name: Build and push Docker image
        uses: docker/build-push-action@v4
        with:
          context: .
          push: true
          tags: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest
          build-args: |
            VITE_BASE_URL=${{ secrets.PROD_VITE_BASE_URL }}

  deploy:
    needs: build-and-push
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to VPS
        uses: appleboy/ssh-action@master
        with:
          host: ${{ secrets.HOST }}
          username: ${{ secrets.USERNAME }}
          password: ${{ secrets.PASSWORD }}
          port: 22
          script: |
            # 1. Đăng nhập vào GHCR trên VPS (Dùng Personal Access Token)
            echo "${{ secrets.VPS_GHCR_PAT }}" | docker login ghcr.io -u ${{ github.actor }} --password-stdin

            # 2. Pull image mới nhất về
            docker pull ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest

            # 3. Stop và xóa container cũ
            docker stop admin-page-fe || true
            docker rm admin-page-fe || true

            # 4. Chạy container mới
            docker run --name admin-page-fe -dp 3000:80 ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:latest

            # 5. Dọn dẹp image cũ (Optional)
            docker image prune -f
```

### 10.3. Tạo GitHub Personal Access Token (PAT) cho GHCR

Trước khi setup secrets, cần tạo Personal Access Token để VPS có thể đăng nhập vào GHCR:

1. Vào GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Click "Generate new token (classic)"
3. Đặt tên token (ví dụ: `VPS-GHCR-Access`)
4. Chọn scope: **`read:packages`** (để pull images từ GHCR)
5. Click "Generate token"
6. **Copy token ngay** (chỉ hiển thị 1 lần) và lưu lại

### 10.4. Thiết lập GitHub Secrets

#### Cho Backend Repository (admin-page-be):

Vào GitHub repository → Settings → Secrets and variables → Actions → New repository secret

Thêm các secrets sau:

1. **HOST**: Địa chỉ IP của VPS
2. **USERNAME**: Username trên VPS
3. **PASSWORD**: Password của user trên VPS
4. **VPS_GHCR_PAT**: Personal Access Token đã tạo ở bước 10.3 (để VPS đăng nhập vào GHCR)

#### Cho Frontend Repository (admin-page-fe):

Vào GitHub repository → Settings → Secrets and variables → Actions → New repository secret

Thêm các secrets sau:

1. **HOST**: Địa chỉ IP của VPS
2. **USERNAME**: Username trên VPS (ví dụ: `marketing`)
3. **PASSWORD**: Password của user trên VPS
4. **PROD_VITE_BASE_URL**: Backend API URL (ví dụ: `https://yourdomain.com/backend/api/v1`)
5. **VPS_GHCR_PAT**: Personal Access Token đã tạo ở bước 10.3 (để VPS đăng nhập vào GHCR)

**Lưu ý:** `GITHUB_TOKEN` được tự động tạo bởi GitHub Actions, không cần thêm thủ công.

### 10.5. Setup Project trên VPS lần đầu

#### 10.5.1. Tạo cấu trúc thư mục

```bash
# SSH vào VPS
ssh <username>@<vps_ip>

# Tạo cấu trúc thư mục
mkdir -p ~/projects/admin-page/envs
```

#### 10.5.2. Đăng nhập vào GHCR trên VPS

```bash
# Đăng nhập vào GHCR (thay <your-username> và <your-pat-token>)
echo "<your-pat-token>" | docker login ghcr.io -u <your-username> --password-stdin

# Kiểm tra đăng nhập thành công
docker login ghcr.io
```

**Lưu ý:**

- `<your-username>` là username GitHub của bạn
- `<your-pat-token>` là Personal Access Token đã tạo ở bước 10.3
- Có thể lưu token vào file để không phải nhập lại: `echo "<your-pat-token>" > ~/.ghcr_token` (nhớ set quyền: `chmod 600 ~/.ghcr_token`)

#### 10.5.3. Tạo file .env cho Backend

```bash
# Tạo file .env cho backend
nano ~/projects/admin-page/envs/be.env
```

Nội dung file `be.env`:

```env
PORT=5000
MONGO_CONNECTION=mongo_url
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
JWT_SECRET=your_jwt_secret_key
```

#### 10.5.4. Pull và chạy Backend lần đầu

```bash
# Pull image từ GHCR (thay <owner>/<repo-name> bằng tên repo thực tế)
# Ví dụ: ghcr.io/xuanphat0505/admin-page-be:latest
docker pull ghcr.io/<owner>/<repo-name>:latest

# Chạy container backend
docker run --name admin-page-be -dp 5000:5000 \
  --env-file ~/projects/admin-page/envs/be.env \
  ghcr.io/<owner>/<repo-name>:latest

# Kiểm tra logs
docker logs -f admin-page-be
```

#### 10.5.5. Pull và chạy Frontend lần đầu

```bash
# Pull image từ GHCR (thay <owner>/<repo-name> bằng tên repo thực tế)
# Ví dụ: ghcr.io/xuanphat0505/admin-page-fe:latest
docker pull ghcr.io/<owner>/<repo-name>:latest

# Chạy container frontend
docker run --name admin-page-fe -dp 3000:80 \
  ghcr.io/<owner>/<repo-name>:latest

# Kiểm tra logs
docker logs -f admin-page-fe
```

**Lưu ý về VITE_BASE_URL:**

- Image frontend đã được build với `VITE_BASE_URL` từ GitHub Secrets
- Nếu cần thay đổi, phải rebuild image trên GitHub Actions với secret mới
- Format: `https://yourdomain.com/backend/api/v1` hoặc `http://yourdomain.com/backend/api/v1`

### 10.6. Kiểm tra services

```bash
# Kiểm tra các images đã pull từ GHCR
docker images | grep ghcr.io

# Kiểm tra containers đang chạy
docker ps

# Kiểm tra logs
docker logs admin-page-be
docker logs admin-page-fe
```

### 10.7. Lưu ý quan trọng

**Về GitHub Container Registry (GHCR):**

- Images được build và push tự động khi push code lên branch `production`
- VPS chỉ cần pull image từ GHCR, không cần build trên VPS
- Đảm bảo VPS đã đăng nhập vào GHCR trước khi pull images
- Images được lưu tại: `ghcr.io/<owner>/<repo-name>:latest`

**Về SSH Authentication:**

- Workflow này sử dụng **password authentication** thay vì SSH key
- Đảm bảo password được lưu an toàn trong GitHub Secrets
- Nếu muốn dùng SSH key, thay `password` bằng `key` trong workflow

**Về Personal Access Token (PAT):**

- PAT cần có scope `read:packages` để pull images từ GHCR
- Token được lưu trong GitHub Secrets với tên `VPS_GHCR_PAT`
- Token có thể được sử dụng cho nhiều repositories

**Về Branch:**

- Cả 2 repositories đều deploy từ branch `production`
- Chỉ push code lên branch `production` khi đã test kỹ
- Mỗi lần push sẽ trigger build và deploy tự động

**Về Port Mapping:**

- Backend: `5000:5000` (host:container)
- Frontend: `3000:80` (host:container)
- Đảm bảo ports không bị conflict với services khác

**Về Environment Variables:**

- Backend: Sử dụng file `.env` riêng biệt tại `/home/marketing/projects/admin-page/envs/be.env`
- Frontend: Sử dụng build argument `VITE_BASE_URL` từ GitHub Secrets khi build image
- **KHÔNG** commit file `.env` lên GitHub

## 11. Cấu hình Nginx làm Reverse Proxy

### 11.1. Cài đặt Nginx trên VPS

```bash
# Update package list
sudo apt update

# Cài đặt Nginx
sudo apt install nginx -y

# Khởi động và enable Nginx
sudo systemctl start nginx
sudo systemctl enable nginx

# Kiểm tra trạng thái Nginx
sudo systemctl status nginx
```

### 11.2. Cấu hình tường lửa (Firewall)

```bash
# Kiểm tra trạng thái firewall
sudo ufw status

# Xem danh sách các profile của tường lửa
sudo ufw app list

# Cho phép Nginx Full (cả HTTP và HTTPS)
sudo ufw allow 'Nginx Full'

# Hoặc cho phép riêng từng port:
# Cho phép HTTP (port 80)
sudo ufw allow 'Nginx HTTP'

# Cho phép HTTPS (port 443)
sudo ufw allow 'Nginx HTTPS'

# Cho phép SSH (port 22) - quan trọng để không bị khóa khỏi VPS
sudo ufw allow 'OpenSSH'

# Hoặc cho phép port cụ thể:
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Kích hoạt firewall
sudo ufw enable

# Kiểm tra lại trạng thái
sudo ufw status
```

**Lưu ý quan trọng:**

- **PHẢI** cho phép SSH (port 22) trước khi enable firewall, nếu không sẽ bị khóa khỏi VPS
- Nếu đã bị khóa, cần truy cập qua console của VPS provider để tắt firewall
- Sau khi cấu hình xong, kiểm tra lại với `sudo ufw status`

### 11.3. Tạo cấu hình Nginx với domain duy nhất

```bash
# Tạo file cấu hình với tên là domain của bạn (ví dụ: yourdomain.com)
sudo nano /etc/nginx/sites-available/yourdomain.com
```

**Lưu ý:** Thay `yourdomain.com` bằng domain thực tế của bạn (ví dụ: `admin.automationland.vn`)

Nội dung file:

```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;  # Thay bằng domain của bạn

    # Frontend - location /
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Backend API - location /backend/
    location /backend/ {
        proxy_pass http://localhost:5000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**Giải thích:**

- `location /` → Frontend chạy trên port 3000
- `location /backend/` → Backend API chạy trên port 5000
- Khi truy cập `yourdomain.com/backend/api/v1/...`, Nginx sẽ proxy đến `http://localhost:5000/api/v1/...` (prefix `/backend/` được loại bỏ nhờ trailing slash trong `proxy_pass`)

### 11.4. Kích hoạt site

```bash
# Enable site (thay yourdomain.com bằng domain thực tế của bạn)
sudo ln -s /etc/nginx/sites-available/yourdomain.com /etc/nginx/sites-enabled/

# Xóa default site (optional)
sudo rm /etc/nginx/sites-enabled/default

# Test cấu hình Nginx
sudo nginx -t

# Nếu test thành công, reload Nginx
sudo systemctl reload nginx
```

### 11.5. Kiểm tra cấu hình

```bash
# Kiểm tra Nginx đang chạy
sudo systemctl status nginx

# Kiểm tra các site đã được enable
ls -la /etc/nginx/sites-enabled/

# Test kết nối từ local
curl http://localhost:3000
curl http://localhost:5000/api/v1
```

### 11.6. Lưu ý quan trọng

- Đảm bảo domain đã được trỏ về IP của VPS (A record)
- Kiểm tra firewall: `sudo ufw status` và mở port 80, 443 nếu cần
- Sau khi cấu hình Nginx, có thể truy cập:
  - Frontend: `http://yourdomain.com/`
  - Backend API: `http://yourdomain.com/backend/api/v1/...`
- **Quan trọng:** Cần cập nhật `VITE_BASE_URL` trong Frontend để trỏ đến `/backend/api/v1` thay vì `http://localhost:5000/api/v1`

## 12. Cài đặt SSL Certificate với Certbot

### 12.1. Cài đặt Certbot

```bash
# Update package list
sudo apt update

# Cài đặt Certbot và plugin Nginx
sudo apt install certbot python3-certbot-nginx -y

# Kiểm tra cài đặt
certbot --version
```

### 12.2. Lấy SSL Certificate cho domain

```bash
# Thay yourdomain.com bằng domain thực tế của bạn
sudo certbot --nginx -d yourdomain.com
```

**Lưu ý:** Vì đã cấu hình 1 domain duy nhất với 2 location (`/` và `/backend/`), chỉ cần 1 SSL certificate cho domain chính.

### 12.3. Kiểm tra cấu hình SSL

Sau khi chạy certbot, Nginx sẽ tự động được cấu hình để:

- Redirect HTTP (port 80) sang HTTPS (port 443)
- Sử dụng SSL certificate từ Let's Encrypt
- Tự động renew certificate

```bash
# Kiểm tra cấu hình Nginx sau khi cài SSL
sudo nginx -t

# Reload Nginx để áp dụng cấu hình mới
sudo systemctl reload nginx

# Kiểm tra certificate
sudo certbot certificates
```

### 12.4. Test Auto-renewal

```bash
# Test auto-renewal (dry-run)
sudo certbot renew --dry-run

# Nếu thành công, certificate sẽ tự động được renew trước khi hết hạn
```

### 12.5. Cấu hình Auto-renewal (nếu cần)

Certbot tự động tạo một cron job hoặc systemd timer để renew certificate. Kiểm tra:

```bash
# Kiểm tra cron job
sudo crontab -l

# Hoặc kiểm tra systemd timer
sudo systemctl list-timers | grep certbot
```

### 12.6. Renew Certificate thủ công (nếu cần)

```bash
# Renew tất cả certificates
sudo certbot renew

# Renew một domain cụ thể (thay yourdomain.com bằng domain thực tế)
sudo certbot renew --cert-name yourdomain.com
```

### 12.7. Kiểm tra SSL sau khi cài đặt

```bash
# Test HTTPS từ local
curl https://yourdomain.com
curl https://yourdomain.com/backend/api/v1/health

# Hoặc truy cập từ browser và kiểm tra:
# - URL có https://
# - Có biểu tượng khóa xanh
# - Certificate hợp lệ
# - Frontend: https://yourdomain.com/
# - Backend API: https://yourdomain.com/backend/api/v1/...
```

### 12.8. Lưu ý quan trọng

- **Domain phải đã được trỏ về IP VPS** trước khi chạy certbot
- Certbot yêu cầu port 80 và 443 mở để verify domain
- Certificate Let's Encrypt có thời hạn 90 ngày, tự động renew
- Nếu có lỗi, kiểm tra logs: `sudo tail -f /var/log/letsencrypt/letsencrypt.log`
- Đảm bảo firewall cho phép port 80 và 443: `sudo ufw allow 80` và `sudo ufw allow 443`

### 12.9. Troubleshooting

```bash
# Nếu certbot lỗi, kiểm tra:
# 1. Domain đã trỏ về IP chưa
nslookup yourdomain.com

# 2. Port 80 và 443 đã mở chưa
sudo ufw status

# 3. Nginx đang chạy chưa
sudo systemctl status nginx

# 4. Xem logs chi tiết
sudo certbot --nginx -d yourdomain.com --verbose
```

## Ghi chú quan trọng

### Bảo mật

- **KHÔNG** commit file `.env` lên GitHub
- Sử dụng GitHub Secrets cho các thông tin nhạy cảm
- Thay đổi JWT_SECRET thành giá trị ngẫu nhiên mạnh
- Sử dụng SSL/HTTPS cho production
- Giới hạn quyền truy cập SSH (chỉ cho phép key-based authentication)
