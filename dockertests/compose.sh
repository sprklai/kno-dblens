#!/usr/bin/env bash
# Script to manage docker-compose test databases

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Available databases
AVAILABLE_DBS=("sqlite" "postgres" "mysql" "mongodb" "mariadb" "cockroachdb" "all")

# Function to print colored output
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to show usage
show_usage() {
    cat << EOF
Usage: ./compose.sh [DATABASE] [COMMAND]

Manage docker-compose test databases.

DATABASES:
    sqlite       SQLite test database
    postgres     PostgreSQL test database
    mysql        MySQL test database
    mongodb      MongoDB test database
    mariadb      MariaDB test database (port 3308)
    cockroachdb  CockroachDB test database (port 26257)
    all          All test databases

COMMANDS:
    up           Start the database(s)
    down         Stop the database(s)
    restart      Restart the database(s)
    status       Show status of the database(s)
    logs         Show logs from the database(s)
    clean        Stop and remove volumes (WARNING: deletes data)

EXAMPLES:
    ./compose.sh postgres up        # Start PostgreSQL
    ./compose.sh mysql down         # Stop MySQL
    ./compose.sh all status         # Show status of all databases
    ./compose.sh postgres clean     # Remove PostgreSQL with volumes

EOF
}

# Function to check if a database is valid
is_valid_db() {
    local db=$1
    for valid_db in "${AVAILABLE_DBS[@]}"; do
        if [ "$db" = "$valid_db" ]; then
            return 0
        fi
    done
    return 1
}

# Function to get compose file for a database
get_compose_file() {
    local db=$1
    case $db in
        sqlite)
            echo "sqlite/docker-compose.yml"
            ;;
        postgres)
            echo "postgres/docker-compose.yml"
            ;;
        mysql)
            echo "mysql/docker-compose.yml"
            ;;
        mongodb)
            echo "mongodb/docker-compose.yml"
            ;;
        mariadb)
            echo "mariadb/docker-compose.yml"
            ;;
        cockroachdb)
            echo "cockroachdb/docker-compose.yml"
            ;;
    esac
}

# Function to execute command on a database
execute_db_command() {
    local db=$1
    local command=$2
    local compose_file

    if [ "$db" = "all" ]; then
        print_info "Executing '$command' on all databases..."
        for db_type in sqlite postgres mysql mongodb mariadb cockroachdb; do
            execute_db_command "$db_type" "$command"
        done
        return 0
    fi

    compose_file=$(get_compose_file "$db")

    if [ ! -f "$compose_file" ]; then
        print_error "Compose file not found: $compose_file"
        return 1
    fi

    print_info "Executing '$command' on $db..."

    case $command in
        up)
            docker-compose -f "$compose_file" up -d
            print_success "$db started"
            ;;
        down)
            docker-compose -f "$compose_file" down
            print_success "$db stopped"
            ;;
        restart)
            docker-compose -f "$compose_file" restart
            print_success "$db restarted"
            ;;
        status)
            docker-compose -f "$compose_file" ps
            ;;
        logs)
            docker-compose -f "$compose_file" logs -f
            ;;
        clean)
            print_warning "This will stop $db and remove all volumes!"
            read -p "Are you sure? (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                docker-compose -f "$compose_file" down -v
                print_success "$db cleaned"
            else
                print_info "Clean cancelled"
            fi
            ;;
        *)
            print_error "Unknown command: $command"
            return 1
            ;;
    esac
}

# Main script logic
main() {
    local db=$1
    local command=$2

    # Show usage if no arguments
    if [ -z "$db" ] || [ -z "$command" ]; then
        show_usage
        exit 1
    fi

    # Validate database
    if ! is_valid_db "$db"; then
        print_error "Invalid database: $db"
        echo ""
        show_usage
        exit 1
    fi

    # Execute command
    execute_db_command "$db" "$command"
}

# Run main
main "$@"
