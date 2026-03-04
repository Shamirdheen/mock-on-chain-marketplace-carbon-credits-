import requests
import sys
import json
from datetime import datetime

class CarbonChainAPITester:
    def __init__(self, base_url="https://1259418e-b022-4c41-b59a-e35f55699a28.preview.emergentagent.com"):
        self.base_url = base_url
        self.admin_token = None
        self.user_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []

    def log_result(self, test_name, success, message=""):
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {test_name}")
        else:
            print(f"❌ {test_name}: {message}")
            self.failed_tests.append(f"{test_name}: {message}")

    def run_test(self, name, method, endpoint, expected_status, data=None, auth_token=None):
        """Run a single API test"""
        url = f"{self.base_url}{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if auth_token:
            headers['Authorization'] = f'Bearer {auth_token}'

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)

            success = response.status_code == expected_status
            result_data = {}
            try:
                result_data = response.json()
            except:
                pass

            self.log_result(name, success, f"Expected {expected_status}, got {response.status_code}")
            return success, result_data, response.status_code

        except Exception as e:
            self.log_result(name, False, str(e))
            return False, {}, 0

    def test_health_check(self):
        """Test API health endpoint"""
        success, data, status = self.run_test(
            "Health Check",
            "GET", 
            "/api/health", 
            200
        )
        return success

    def test_auth_flow(self):
        """Test complete authentication flow"""
        print("\n📝 Testing Authentication...")
        
        # Test admin login
        success, data, status = self.run_test(
            "Admin Login",
            "POST",
            "/api/auth/login",
            200,
            {"email": "admin@carbonchain.io", "password": "admin123"}
        )
        
        if success and 'token' in data:
            self.admin_token = data['token']
            print(f"   Admin token acquired: {self.admin_token[:20]}...")
        else:
            return False
            
        # Test user login
        success, data, status = self.run_test(
            "User Login",
            "POST",
            "/api/auth/login",
            200,
            {"email": "alice@example.com", "password": "password123"}
        )
        
        if success and 'token' in data:
            self.user_token = data['token']
            print(f"   User token acquired: {self.user_token[:20]}...")
            return True
        
        return False

    def test_protected_endpoints(self):
        """Test protected endpoints with authentication"""
        print("\n🔐 Testing Protected Endpoints...")
        
        tests = [
            ("Get Current User", "GET", "/api/auth/me", 200, None, self.user_token),
            ("Get Dashboard", "GET", "/api/dashboard", 200, None, self.user_token),
            ("Get User Tokens", "GET", "/api/tokens", 200, None, self.user_token),
            ("Get User Proofs", "GET", "/api/proofs", 200, None, self.user_token),
            ("Get Marketplace", "GET", "/api/marketplace", 200, None, None),  # Public endpoint
            ("Get Leaderboard", "GET", "/api/leaderboard", 200, None, None),  # Public endpoint
            ("Get Market Trends", "GET", "/api/dashboard/market-trends", 200, None, None),  # Public endpoint
        ]
        
        all_passed = True
        for test in tests:
            success, _, _ = self.run_test(*test)
            if not success:
                all_passed = False
                
        return all_passed

    def test_admin_endpoints(self):
        """Test admin-only endpoints"""
        print("\n👑 Testing Admin Endpoints...")
        
        tests = [
            ("Admin Stats", "GET", "/api/admin/stats", 200, None, self.admin_token),
            ("Admin Pending Proofs", "GET", "/api/admin/pending", 200, None, self.admin_token),
            ("All Proofs (Admin)", "GET", "/api/proofs/all", 200, None, self.admin_token),
        ]
        
        all_passed = True
        for test in tests:
            success, _, _ = self.run_test(*test)
            if not success:
                all_passed = False
                
        # Test unauthorized access
        success, _, status = self.run_test(
            "Admin Stats (Unauthorized)", 
            "GET", 
            "/api/admin/stats", 
            403, 
            None, 
            self.user_token
        )
        if not success and status != 403:
            all_passed = False
            
        return all_passed

    def test_proof_submission(self):
        """Test proof submission workflow"""
        print("\n📋 Testing Proof Submission...")
        
        proof_data = {
            "proof_type": "tree_planting",
            "title": "Test Tree Planting Project",
            "description": "A test project for automated testing purposes with detailed documentation of tree planting activities.",
            "evidence_url": "https://example.com/evidence.jpg",
            "quantity_claimed": 100.0,
            "location": "Test Forest, TestLand"
        }
        
        success, data, _ = self.run_test(
            "Submit Proof",
            "POST",
            "/api/proofs/submit",
            200,
            proof_data,
            self.user_token
        )
        
        if success and 'proof_id' in data:
            proof_id = data['proof_id']
            print(f"   Proof submitted with ID: {proof_id}")
            
            # Test admin verification
            verify_data = {
                "status": "approved",
                "admin_notes": "Test approval via automated testing",
                "verified_quantity": data.get('ai_score', 50.0)
            }
            
            success, verify_result, _ = self.run_test(
                "Admin Verify Proof",
                "PUT",
                f"/api/proofs/{proof_id}/verify",
                200,
                verify_data,
                self.admin_token
            )
            
            return success
        
        return False

    def test_marketplace_operations(self):
        """Test marketplace buying operations"""
        print("\n🏪 Testing Marketplace Operations...")
        
        # Get marketplace listings
        success, data, _ = self.run_test(
            "Get Marketplace Listings",
            "GET",
            "/api/marketplace",
            200
        )
        
        if not success or not data.get('listings'):
            self.log_result("Marketplace Test", False, "No listings available for testing")
            return False
            
        # Try to buy from first available listing
        listings = data['listings']
        if listings:
            listing = listings[0]
            buy_qty = min(0.1, listing['remaining_quantity'])
            
            buy_data = {"quantity": buy_qty}
            
            success, buy_result, _ = self.run_test(
                "Buy from Marketplace",
                "POST",
                f"/api/marketplace/{listing['listing_id']}/buy",
                200,
                buy_data,
                self.user_token
            )
            
            return success
        
        return False

    def test_token_operations(self):
        """Test token retirement operations"""
        print("\n🪙 Testing Token Operations...")
        
        # Get user tokens first
        success, data, _ = self.run_test(
            "Get User Tokens for Operations",
            "GET",
            "/api/tokens",
            200,
            None,
            self.user_token
        )
        
        if success and data.get('tokens'):
            tokens = data['tokens']
            available_token = None
            
            for token in tokens:
                if token.get('available_quantity', 0) > 0.1:
                    available_token = token
                    break
            
            if available_token:
                # Test token retirement
                retire_data = {
                    "quantity": 0.05,
                    "reason": "Automated testing carbon offset"
                }
                
                success, retire_result, _ = self.run_test(
                    "Retire Token Credits",
                    "POST",
                    f"/api/tokens/{available_token['token_id']}/retire",
                    200,
                    retire_data,
                    self.user_token
                )
                
                return success
            else:
                self.log_result("Token Retirement", False, "No tokens with sufficient quantity available")
        
        return False

    def test_wallet_connection(self):
        """Test wallet connection functionality"""
        print("\n👛 Testing Wallet Connection...")
        
        wallet_data = {
            "wallet_address": "0x1234567890123456789012345678901234567890"
        }
        
        success, _, _ = self.run_test(
            "Connect Wallet",
            "POST",
            "/api/wallet/connect",
            200,
            wallet_data,
            self.user_token
        )
        
        return success

    def test_innovative_features(self):
        """Test iteration 3 innovative features (Green Score, Calculator, Staking, etc.)"""
        print("\n🌟 Testing Innovative Features (Green Score, Calculator, Staking, etc.)...")
        
        all_passed = True
        
        # Test Green Score endpoints
        success, score_data, _ = self.run_test(
            "Get My Green Score",
            "GET",
            "/api/green-score/me",
            200,
            None,
            self.user_token
        )
        if not success:
            all_passed = False
        elif score_data:
            print(f"   Green Score: {score_data.get('score', 0)} | Tier: {score_data.get('tier', 'Unknown')}")
        
        # Test Carbon Footprint Calculator
        calc_data = {
            "electricity_kwh": 900,
            "car_miles": 200,
            "flights_hours": 10,
            "meat_meals_per_week": 5,
            "household_size": 2
        }
        success, calc_result, _ = self.run_test(
            "Carbon Footprint Calculator",
            "POST",
            "/api/calculator/footprint",
            200,
            calc_data
        )
        if not success:
            all_passed = False
        elif calc_result:
            print(f"   Footprint calculated: {calc_result.get('total_footprint_tonnes', 0)} tonnes CO2/year")
            print(f"   Offset cost: ${calc_result.get('offset_cost', 0)}")
        
        # Test Achievement Badges
        success, badges_data, _ = self.run_test(
            "Get My Badges",
            "GET",
            "/api/badges/me", 
            200,
            None,
            self.user_token
        )
        if not success:
            all_passed = False
        elif badges_data:
            earned_count = badges_data.get('total_earned', 0)
            total_badges = len(badges_data.get('badges', []))
            print(f"   Badges earned: {earned_count}/{total_badges}")
        
        # Test Staking endpoints
        success, staking_data, _ = self.run_test(
            "Get My Staking Info", 
            "GET",
            "/api/staking/me",
            200,
            None,
            self.user_token
        )
        if not success:
            all_passed = False
        elif staking_data:
            total_staked = staking_data.get('total_staked', 0)
            total_rewards = staking_data.get('total_rewards', 0)
            print(f"   Total staked: {total_staked:.4f} | Rewards: {total_rewards:.6f}")
        
        # Test staking a small amount if user has tokens
        success, tokens_data, _ = self.run_test(
            "Get Tokens for Staking",
            "GET", 
            "/api/tokens",
            200,
            None,
            self.user_token
        )
        if success and tokens_data.get('tokens'):
            for token in tokens_data['tokens']:
                if token.get('available_quantity', 0) > 0.1:
                    stake_data = {
                        "token_id": token['token_id'],
                        "quantity": 0.05
                    }
                    success, stake_result, _ = self.run_test(
                        "Stake Credits",
                        "POST",
                        "/api/staking/stake",
                        200,
                        stake_data,
                        self.user_token
                    )
                    if success and stake_result:
                        print(f"   Staked 0.05 credits successfully, APY: {stake_result.get('apy', 5)}%")
                        # Now test unstaking
                        if 'stake_id' in stake_result:
                            unstake_data = {"stake_id": stake_result['stake_id']}
                            success, unstake_result, _ = self.run_test(
                                "Unstake Credits", 
                                "POST",
                                "/api/staking/unstake",
                                200,
                                unstake_data,
                                self.user_token
                            )
                            if success and unstake_result:
                                print(f"   Unstaked successfully, earned {unstake_result.get('rewards_earned', 0):.6f} rewards")
                    break
        
        # Test Certificates
        success, certs_data, _ = self.run_test(
            "Get My Certificates",
            "GET",
            "/api/certificates/me",
            200,
            None,
            self.user_token  
        )
        if not success:
            all_passed = False
        elif certs_data:
            cert_count = len(certs_data.get('certificates', []))
            print(f"   User has {cert_count} retirement certificates")
        
        # Test Platform Impact Dashboard
        success, impact_data, _ = self.run_test(
            "Platform Impact Dashboard",
            "GET",
            "/api/impact",
            200
        )
        if not success:
            all_passed = False
        elif impact_data:
            total_retired = impact_data.get('total_retired', 0)
            total_users = impact_data.get('total_users', 0)
            print(f"   Platform impact: {total_retired} tonnes retired by {total_users} users")
            if impact_data.get('impact'):
                trees = impact_data['impact'].get('trees_planted', 0)
                print(f"   Equivalent to {trees} trees planted")
        
        return all_passed

    def test_opensea_style_endpoints(self):
        """Test new OpenSea-style marketplace endpoints"""
        print("\n🖼️ Testing OpenSea-style Endpoints...")
        
        all_passed = True
        
        # Test explore endpoint
        success, data, _ = self.run_test(
            "Explore Tokens (All)",
            "GET",
            "/api/explore",
            200
        )
        if not success:
            all_passed = False
        elif data and 'tokens' in data:
            print(f"   Found {len(data['tokens'])} tokens in explore")
            
            # Test explore with filters
            success, _, _ = self.run_test(
                "Explore with Collection Filter",
                "GET", 
                "/api/explore?collection=Verdant%20Canopy",
                200
            )
            if not success:
                all_passed = False
                
            # Test explore with search
            success, _, _ = self.run_test(
                "Explore with Search",
                "GET",
                "/api/explore?search=tree&sort_by=price_low",
                200
            )
            if not success:
                all_passed = False
        
        # Get a token for detailed testing
        if data and data.get('tokens'):
            test_token_id = data['tokens'][0]['token_id']
            print(f"   Using token {test_token_id} for detailed testing")
            
            # Test token detail
            success, detail_data, _ = self.run_test(
                "Token Detail",
                "GET",
                f"/api/tokens/{test_token_id}/detail",
                200
            )
            if not success:
                all_passed = False
            else:
                print(f"   Token detail loaded: {detail_data.get('token', {}).get('quantity', 0):.2f} credits")
            
            # Test favorites (requires auth)
            success, _, _ = self.run_test(
                "Toggle Favorite",
                "POST",
                f"/api/tokens/{test_token_id}/favorite",
                200,
                None,
                self.user_token
            )
            if not success:
                all_passed = False
                
            # Get favorites list
            success, fav_data, _ = self.run_test(
                "Get Favorites List",
                "GET",
                "/api/favorites",
                200,
                None,
                self.user_token
            )
            if not success:
                all_passed = False
            else:
                print(f"   User has {len(fav_data.get('tokens', []))} favorites")
            
            # Test making an offer (only if not owner)
            token_owner = detail_data.get('token', {}).get('owner_id')
            if token_owner and token_owner != self._get_current_user_id():
                offer_data = {
                    "price": 25.00,
                    "message": "Test offer from automated testing"
                }
                success, _, _ = self.run_test(
                    "Make Offer",
                    "POST",
                    f"/api/tokens/{test_token_id}/offer",
                    200,
                    offer_data,
                    self.user_token
                )
                if not success:
                    all_passed = False
        
        # Test collections endpoint
        success, collections_data, _ = self.run_test(
            "Get Collections",
            "GET",
            "/api/collections",
            200
        )
        if not success:
            all_passed = False
        elif collections_data:
            print(f"   Found {len(collections_data.get('collections', []))} collections")
        
        # Test activity feed
        success, activity_data, _ = self.run_test(
            "Activity Feed", 
            "GET",
            "/api/activity",
            200
        )
        if not success:
            all_passed = False
        elif activity_data:
            print(f"   Activity feed has {len(activity_data.get('activities', []))} events")
        
        # Test offers received (requires auth)
        success, offers_data, _ = self.run_test(
            "Received Offers",
            "GET",
            "/api/offers/received",
            200,
            None,
            self.user_token
        )
        if not success:
            all_passed = False
        elif offers_data:
            print(f"   User has {len(offers_data.get('offers', []))} received offers")
        
        # Test user profile (get current user's profile)
        current_user_id = self._get_current_user_id()
        if current_user_id:
            success, profile_data, _ = self.run_test(
                "User Profile",
                "GET", 
                f"/api/users/{current_user_id}/profile",
                200
            )
            if not success:
                all_passed = False
            elif profile_data:
                user_info = profile_data.get('user', {})
                print(f"   Profile loaded for {user_info.get('name', 'Unknown')} with {len(profile_data.get('tokens', []))} tokens")
        
        return all_passed

    def _get_current_user_id(self):
        """Helper to get current user ID"""
        try:
            success, data, _ = self.run_test(
                "Get Current User (Helper)",
                "GET",
                "/api/auth/me", 
                200,
                None,
                self.user_token
            )
            if success and data:
                return data.get('user_id')
        except:
            pass
        return None

def main():
    print("🚀 Starting CarbonChain API Tests...")
    print("=" * 50)
    
    tester = CarbonChainAPITester()
    
    # Test sequence
    tests_passed = []
    
    # 1. Health check
    tests_passed.append(tester.test_health_check())
    
    # 2. Authentication flow
    auth_success = tester.test_auth_flow()
    tests_passed.append(auth_success)
    
    if not auth_success:
        print("\n❌ Authentication failed, skipping remaining tests")
        return 1
    
    # 3. Protected endpoints
    tests_passed.append(tester.test_protected_endpoints())
    
    # 4. Admin endpoints
    tests_passed.append(tester.test_admin_endpoints())
    
    # 5. Proof submission workflow
    tests_passed.append(tester.test_proof_submission())
    
    # 6. Marketplace operations
    tests_passed.append(tester.test_marketplace_operations())
    
    # 7. Token operations
    tests_passed.append(tester.test_token_operations())
    
    # 8. Wallet connection
    tests_passed.append(tester.test_wallet_connection())
    
    # 9. OpenSea-style endpoints (Iteration 2)
    tests_passed.append(tester.test_opensea_style_endpoints())
    
    # 10. Innovative features (Iteration 3 - NEW)
    tests_passed.append(tester.test_innovative_features())
    
    # Print summary
    print("\n" + "=" * 50)
    print("📊 TEST SUMMARY")
    print("=" * 50)
    print(f"Total Tests Run: {tester.tests_run}")
    print(f"Tests Passed: {tester.tests_passed}")
    print(f"Tests Failed: {len(tester.failed_tests)}")
    print(f"Success Rate: {(tester.tests_passed / tester.tests_run * 100):.1f}%")
    
    if tester.failed_tests:
        print("\n❌ Failed Tests:")
        for failed in tester.failed_tests:
            print(f"   • {failed}")
    
    return 0 if len(tester.failed_tests) == 0 else 1

if __name__ == "__main__":
    sys.exit(main())