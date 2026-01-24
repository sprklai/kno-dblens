#!/bin/bash
# PostgreSQL SSH Tunnel Test Script
# Automates testing PostgreSQL connection via SSH tunnel

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
SSH_PORT=2222
LOCAL_PORT=5433
DB_HOST="postgres"
DB_PORT=5432
DB_USER="testuser"
DB_NAME="testdb"
SSH_USER="dblens"
SSH_PASSWORD="password"

echo "================================================"
echo "PostgreSQL SSH Tunnel Test"
echo "================================================"

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check prerequisites
echo -e "\n${YELLOW}Checking prerequisites...${NC}"
if ! command_exists docker; then
    echo -e "${RED}Error: docker is not installed${NC}"
    exit 1
fi

if ! command_exists docker-compose; then
    echo -e "${RED}Error: docker-compose is not installed${NC}"
    exit 1
fi

if ! command_exists ssh; then
    echo -e "${RED}Error: ssh client is not installed${NC}"
    exit 1
fi

if ! command_exists psql; then
    echo -e "${YELLOW}Warning: psql is not installed. Skipping database queries.${NC}"
    HAS_PSQL=false
else
    HAS_PSQL=true
fi

echo -e "${GREEN}Prerequisites check passed${NC}"

# 1. Start services
echo -e "\n${YELLOW}Starting Docker services...${NC}"
docker-compose -f docker-compose-ssh.yml up -d

# 2. Wait for services to be healthy
echo -e "\n${YELLOW}Waiting for services to be healthy...${NC}"
MAX_ATTEMPTS=30
ATTEMPT=0

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
    if docker-compose -f docker-compose-ssh.yml ps | grep -q "healthy"; then
        echo -e "${GREEN}Services are healthy${NC}"
        break
    fi
    ATTEMPT=$((ATTEMPT + 1))
    echo -n "."
    sleep 2
done

if [ $ATTEMPT -eq $MAX_ATTEMPTS ]; then
    echo -e "\n${RED}Error: Services did not become healthy in time${NC}"
    docker-compose -f docker-compose-ssh.yml logs
    exit 1
fi

# 3. Test SSH connection
echo -e "\n${YELLOW}Testing SSH connection...${NC}"
if ssh -o ConnectTimeout=5 -o StrictHostKeyChecking=no -p $SSH_PORT $SSH_USER@localhost "echo 'SSH connection successful'" 2>/dev/null; then
    echo -e "${GREEN}SSH connection successful${NC}"
else
    echo -e "${RED}Error: SSH connection failed${NC}"
    echo "Checking SSH container logs:"
    docker logs dblens-postgres-ssh-bastion
    exit 1
fi

# 4. Test internal database connectivity from SSH bastion
echo -e "\n${YELLOW}Testing database connection from SSH bastion...${NC}"
if ssh -o ConnectTimeout=5 -o StrictHostKeyChecking=no -p $SSH_PORT $SSH_USER@localhost \
    "psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c 'SELECT 1 as test;' 2>/dev/null"; then
    echo -e "${GREEN}Internal database connection successful${NC}"
else
    echo -e "${RED}Error: Internal database connection failed${NC}"
    echo "Checking database logs:"
    docker logs dblens-postgres-ssh
    exit 1
fi

# 5. Create SSH tunnel
echo -e "\n${YELLOW}Creating SSH tunnel...${NC}"
ssh -f -N -o StrictHostKeyChecking=no -L ${LOCAL_PORT}:${DB_HOST}:${DB_PORT} -p $SSH_PORT $SSH_USER@localhost 2>/dev/null

# Wait a moment for tunnel to establish
sleep 2

# Check if tunnel is running
if pgrep -f "${LOCAL_PORT}:${DB_HOST}:${DB_PORT}" >/dev/null; then
    echo -e "${GREEN}SSH tunnel created successfully (localhost:${LOCAL_PORT} -> ${DB_HOST}:${DB_PORT})${NC}"
else
    echo -e "${RED}Error: SSH tunnel creation failed${NC}"
    exit 1
fi

# 6. Test database connection through tunnel
if [ "$HAS_PSL" = true ]; then
    echo -e "\n${YELLOW}Testing database connection through SSH tunnel...${NC}"
    if PGPASSWORD=testpass psql -h localhost -p $LOCAL_PORT -U $DB_USER -d $DB_NAME -c "SELECT version();" 2>/dev/null; then
        echo -e "${GREEN}Database connection through tunnel successful${NC}"
    else
        echo -e "${RED}Error: Database connection through tunnel failed${NC}"
        exit 1
    fi

    # 7. Run test queries
    echo -e "\n${YELLOW}Running test queries...${NC}"
    echo "Users count:"
    PGPASSWORD=testpass psql -h localhost -p $LOCAL_PORT -U $DB_USER -d $DB_NAME -c "SELECT COUNT(*) as user_count FROM users;" -t

    echo "Posts count:"
    PGPASSWORD=testpass psql -h localhost -p $LOCAL_PORT -U $DB_USER -d $DB_NAME -c "SELECT COUNT(*) as post_count FROM posts;" -t

    echo "Comments count:"
    PGPASSWORD=testpass psql -h localhost -p $LOCAL_PORT -U $DB_USER -d $DB_NAME -c "SELECT COUNT(*) as comment_count FROM comments;" -t

    echo -e "\n${YELLOW}Sample query results:${NC}"
    PGPASSWORD=testpass psql -h localhost -p $LOCAL_PORT -U $DB_USER -d $DB_NAME -c "
    SELECT u.username, p.title
    FROM users u
    LEFT JOIN posts p ON u.id = p.author_id
    ORDER BY u.id, p.id
    LIMIT 5;
    " 2>/dev/null

    echo -e "${GREEN}Test queries completed${NC}"
else
    echo -e "\n${YELLOW}Skipping database queries (psql not installed)${NC}"
fi

# 8. Cleanup
echo -e "\n${YELLOW}Cleaning up...${NC}"
pkill -f "${LOCAL_PORT}:${DB_HOST}:${DB_PORT}" 2>/dev/null || true
docker-compose -f docker-compose-ssh.yml down -v

echo -e "\n${GREEN}================================================"
echo "All tests completed successfully!"
echo "================================================${NC}"
