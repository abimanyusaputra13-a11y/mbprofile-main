# Recruitment Permission Matrix (Phase 3)

| Capability | Public Visitor | Applicant (Student) | Org Member (`member`) | Org `recruitment_manager` | Org `owner` / `administrator` | `platform_admin` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| View published recruitments & stages | Yes | Yes | Yes | Yes | Yes | Yes |
| Submit / withdraw own application | No | Yes | Yes | Yes | Yes | Yes |
| View own status, timeline & history | No | Yes | Yes | Yes | Yes | Yes |
| View other applicants' data/docs | No | **Never** | No | Yes (own org) | Yes (own org) | Yes |
| View internal `application_reviews` | No | **Never** | No | Yes (own org) | Yes (own org) | Yes |
| Create / edit recruitment periods | No | No | No | Yes (`recruitment.create/update`) | Yes | Yes |
| Manage stages & schedules | No | No | No | Yes (`recruitment.manage_stages`) | Yes | Yes |
| Review applicants & transition status | No | No | No | Yes (`recruitment.review_applications`) | Yes | Yes |
| Publish final results (`recruitment.publish_results`) | No | No | No | No | Yes | Yes |

